use crate::{
    auth::{fail, reply, ApiResult, Reply},
    users::CurrentUser,
};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sqlx::{PgPool, Row};

#[derive(Deserialize)]
pub struct Deal {
    title: String,
    account: String,
    value: i64,
    stage: String,
}

fn check(d: &Deal) -> Result<(), Reply> {
    let stages = ["New", "Qualified", "Proposal", "Negotiation", "Won", "Lost"];
    if d.title.trim().is_empty()
        || d.account.trim().is_empty()
        || d.value < 0
        || !stages.contains(&d.stage.as_str())
    {
        return Err(reply(StatusCode::BAD_REQUEST, "Details sahi nahi hain"));
    }
    Ok(())
}

pub async fn list(State(db): State<PgPool>, user: CurrentUser) -> Result<Json<Value>, Reply> {
    let rows = sqlx::query(
        "SELECT d.id, d.title, d.account, d.value, d.stage, u.name AS owner
         FROM deals d JOIN users u ON u.id = d.owner_id
         WHERE ($1 OR d.owner_id = $2)
         ORDER BY d.id",
    )
    .bind(user.role != "Employee")
    .bind(user.id)
    .fetch_all(&db).await.map_err(fail)?;

    let deals: Vec<Value> = rows.iter().map(|r| json!({
        "id": r.get::<i64, _>("id"),
        "title": r.get::<String, _>("title"),
        "account": r.get::<String, _>("account"),
        "value": r.get::<i64, _>("value"),
        "stage": r.get::<String, _>("stage"),
        "owner": r.get::<String, _>("owner"),
    })).collect();
    Ok(Json(json!(deals)))
}

pub async fn create(
    State(db): State<PgPool>,
    user: CurrentUser,
    Json(d): Json<Deal>,
) -> ApiResult {
    check(&d)?;
    sqlx::query(
        "INSERT INTO deals (title, account, value, stage, owner_id)
         VALUES ($1, $2, $3, $4, $5)",
    )
    .bind(d.title.trim()).bind(d.account.trim()).bind(d.value)
    .bind(&d.stage).bind(user.id)
    .execute(&db).await.map_err(fail)?;
    Ok(reply(StatusCode::CREATED, "Deal ban gayi"))
}

pub async fn update(
    State(db): State<PgPool>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(d): Json<Deal>,
) -> ApiResult {
    check(&d)?;
    let done = sqlx::query(
        "UPDATE deals SET title = $1, account = $2, value = $3, stage = $4
         WHERE id = $5 AND ($6 OR owner_id = $7)",
    )
    .bind(d.title.trim()).bind(d.account.trim()).bind(d.value).bind(&d.stage)
    .bind(id).bind(user.role != "Employee").bind(user.id)
    .execute(&db).await.map_err(fail)?;

    if done.rows_affected() == 0 {
        return Err(reply(StatusCode::NOT_FOUND, "Deal nahi mili"));
    }
    Ok(reply(StatusCode::OK, "Deal update ho gayi"))
}