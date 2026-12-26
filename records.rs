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
use serde_json::{json, Map, Value};
use sqlx::{PgPool, Row};
use std::collections::HashMap;

type Columns = &'static [&'static str];

// Sirf yehi tables aur columns query mein ja sakte hain
fn columns(kind: &str) -> Result<Columns, Reply> {
    match kind {
        "accounts" => Ok(&["name", "industry", "city"]),
        "contacts" => Ok(&["name", "company", "email"]),
        "activities" => Ok(&["type", "subject", "account", "due", "status"]),
        _ => Err(reply(StatusCode::NOT_FOUND, "Record type nahi mila")),
    }
}

fn param(column: &str, n: usize) -> String {
    if column == "due" { format!("${n}::date") } else { format!("${n}") }
}

fn values(cols: Columns, body: &HashMap<String, String>) -> Result<Vec<String>, Reply> {
    cols.iter()
        .map(|c| {
            body.get(*c)
                .map(|v| v.trim().to_string())
                .filter(|v| !v.is_empty())
                .ok_or_else(|| reply(StatusCode::BAD_REQUEST, "Tamam fields zaroori hain"))
        })
        .collect()
}

fn db_error(e: sqlx::Error) -> Reply {
    match e {
        sqlx::Error::Database(d) => {
            eprintln!("Database error: {d}");
            reply(StatusCode::BAD_REQUEST, "Details sahi nahi hain")
        }
        other => fail(other),
    }
}

#[derive(Deserialize)]
pub struct Search {
    q: Option<String>,
    page: Option<i64>,
}

pub async fn list(
    State(db): State<PgPool>,
    user: CurrentUser,
    Path(kind): Path<String>,
    Query(s): Query<Search>,
) -> Result<Json<Value>, Reply> {
    let cols = columns(&kind)?;
    let like = format!("%{}%", s.q.unwrap_or_default().trim());
    let page = s.page.unwrap_or(1).clamp(1, 1_000_000);
    let all = user.role != "Employee";

    let searched: Vec<String> = cols.iter().map(|c| format!("t.{c}::text")).collect();
    let filter = format!(
        "FROM {kind} t JOIN users u ON u.id = t.owner_id
         WHERE ($1 OR t.owner_id = $2) AND concat_ws(' ', {}) ILIKE $3",
        searched.join(", ")
    );

    let total: i64 = sqlx::query_scalar(&format!("SELECT count(*) {filter}"))
        .bind(all).bind(user.id).bind(&like)
        .fetch_one(&db).await.map_err(fail)?;

    let selected: Vec<String> = cols.iter().map(|c| format!("t.{c}::text AS {c}")).collect();
    let sql = format!(
        "SELECT t.id, {}, u.name AS owner {filter} ORDER BY t.id DESC LIMIT 50 OFFSET $4",
        selected.join(", ")
    );
    let rows = sqlx::query(&sql)
        .bind(all).bind(user.id).bind(&like).bind((page - 1) * 50)
        .fetch_all(&db).await.map_err(fail)?;

    let items: Vec<Value> = rows.iter().map(|r| {
        let mut item = Map::new();
        item.insert("id".into(), json!(r.get::<i64, _>("id")));
        for c in cols {
            item.insert((*c).into(), json!(r.get::<String, _>(*c)));
        }
        item.insert("owner".into(), json!(r.get::<String, _>("owner")));
        Value::Object(item)
    }).collect();

    Ok(Json(json!({ "items": items, "total": total, "page": page })))
}

pub async fn create(
    State(db): State<PgPool>,
    user: CurrentUser,
    Path(kind): Path<String>,
    Json(body): Json<HashMap<String, String>>,
) -> ApiResult {
    let cols = columns(&kind)?;
    let data = values(cols, &body)?;
    let marks: Vec<String> = cols.iter().enumerate().map(|(i, c)| param(c, i + 1)).collect();
    let sql = format!(
        "INSERT INTO {kind} ({}, owner_id) VALUES ({}, ${})",
        cols.join(", "),
        marks.join(", "),
        cols.len() + 1
    );
    let mut query = sqlx::query(&sql);
    for v in &data {
        query = query.bind(v);
    }
    query.bind(user.id).execute(&db).await.map_err(db_error)?;
    Ok(reply(StatusCode::CREATED, "Record ban gaya"))
}

pub async fn update(
    State(db): State<PgPool>,
    user: CurrentUser,
    Path((kind, id)): Path<(String, i64)>,
    Json(body): Json<HashMap<String, String>>,
) -> ApiResult {
    let cols = columns(&kind)?;
    let data = values(cols, &body)?;
    let n = cols.len();
    let sets: Vec<String> = cols.iter().enumerate()
        .map(|(i, c)| format!("{c} = {}", param(c, i + 1)))
        .collect();
    let sql = format!(
        "UPDATE {kind} SET {} WHERE id = ${} AND (${} OR owner_id = ${})",
        sets.join(", "), n + 1, n + 2, n + 3
    );
    let mut query = sqlx::query(&sql);
    for v in &data {
        query = query.bind(v);
    }
    let done = query.bind(id).bind(user.role != "Employee").bind(user.id)
        .execute(&db).await.map_err(db_error)?;

    if done.rows_affected() == 0 {
        return Err(reply(StatusCode::NOT_FOUND, "Record nahi mila"));
    }
    Ok(reply(StatusCode::OK, "Record update ho gaya"))
}