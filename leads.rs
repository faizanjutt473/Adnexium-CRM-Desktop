use crate::{
    auth::{fail, reply, ApiResult, Reply},
    users::CurrentUser,
};
use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};

const FILTER: &str = "FROM leads l JOIN users u ON u.id = l.owner_id
    WHERE ($1 OR l.owner_id = $2)
    AND (l.name ILIKE $3 OR l.company ILIKE $3 OR l.source ILIKE $3 OR l.status ILIKE $3)";

#[derive(Deserialize)]
pub struct Search {
    q: Option<String>,
    page: Option<i64>,
}

#[derive(Deserialize)]
pub struct Lead {
    name: String,
    company: String,
    source: String,
    status: String,
}

fn check(l: &Lead) -> Result<(), Reply> {
    let empty = [&l.name, &l.company, &l.source].iter().any(|v| v.trim().is_empty());
    if empty || !["New", "Contacted", "Qualified"].contains(&l.status.as_str()) {
        return Err(reply(StatusCode::BAD_REQUEST, "Details sahi nahi hain"));
    }
    Ok(())
}

fn sees_all(user: &CurrentUser) -> bool {
    user.role != "Employee"
}

pub async fn list(
    State(db): State<PgPool>,
    user: CurrentUser,
    Query(s): Query<Search>,
) -> Result<Json<Value>, Reply> {
    let like = format!("%{}%", s.q.unwrap_or_default().trim());
    let page = s.page.unwrap_or(1).clamp(1, 1_000_000);

    let total: i64 = sqlx::query_scalar(&format!("SELECT count(*) {FILTER}"))
        .bind(sees_all(&user)).bind(user.id).bind(&like)
        .fetch_one(&db).await.map_err(fail)?;

    let rows = sqlx::query(&format!(
        "SELECT l.id, l.name, l.company, l.source, l.status, u.name AS owner {FILTER}
         ORDER BY l.id DESC LIMIT 50 OFFSET $4"
    ))
    .bind(sees_all(&user)).bind(user.id).bind(&like).bind((page - 1) * 50)
    .fetch_all(&db).await.map_err(fail)?;

    let items: Vec<Value> = rows.iter().map(|r| json!({
        "id": r.get::<i64, _>("id"),
        "name": r.get::<String, _>("name"),
        "company": r.get::<String, _>("company"),
        "source": r.get::<String, _>("source"),
        "status": r.get::<String, _>("status"),
        "owner": r.get::<String, _>("owner"),
    })).collect();

    Ok(Json(json!({ "items": items, "total": total, "page": page })))
}

pub async fn create(
    State(db): State<PgPool>,
    user: CurrentUser,
    Json(l): Json<Lead>,
) -> ApiResult {
    check(&l)?;
    sqlx::query(
        "INSERT INTO leads (name, company, source, status, owner_id)
         VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(l.name.trim()).bind(l.company.trim()).bind(l.source.trim())
    .bind(&l.status).bind(user.id)
    .execute(&db).await.map_err(fail)?;
    Ok(reply(StatusCode::CREATED, "Lead ban gayi"))
}

pub async fn update(
    State(db): State<PgPool>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(l): Json<Lead>,
) -> ApiResult {
    check(&l)?;
    let done = sqlx::query(
        "UPDATE leads SET name = $1, company = $2, source = $3, status = $4
         WHERE id = $5 AND ($6 OR owner_id = $7)",
    )
    .bind(l.name.trim()).bind(l.company.trim()).bind(l.source.trim())
    .bind(&l.status).bind(id).bind(sees_all(&user)).bind(user.id)
    .execute(&db).await.map_err(fail)?;

    if done.rows_affected() == 0 {
        return Err(reply(StatusCode::NOT_FOUND, "Lead nahi mili"));
    }
    Ok(reply(StatusCode::OK, "Lead update ho gayi"))
}

pub async fn convert(
    State(db): State<PgPool>,
    user: CurrentUser,
    Path(id): Path<i64>,
) -> ApiResult {
    let mut tx = db.begin().await.map_err(fail)?;
    let lead = sqlx::query(
        "DELETE FROM leads WHERE id = $1 AND ($2 OR owner_id = $3)
         RETURNING name, company, owner_id",
    )
    .bind(id).bind(sees_all(&user)).bind(user.id)
    .fetch_optional(&mut *tx).await.map_err(fail)?
    .ok_or_else(|| reply(StatusCode::NOT_FOUND, "Lead nahi mili"))?;

    sqlx::query("INSERT INTO deals (title, account, owner_id) VALUES ($1, $2, $3)")
        .bind(format!("{} deal", lead.get::<String, _>("name")))
        .bind(lead.get::<String, _>("company"))
        .bind(lead.get::<i64, _>("owner_id"))
        .execute(&mut *tx).await.map_err(fail)?;

    tx.commit().await.map_err(fail)?;
    Ok(reply(StatusCode::OK, "Lead deal ban gayi"))
}