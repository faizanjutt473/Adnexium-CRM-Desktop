use crate::auth::{fail, hex, reply, ApiResult, Reply};
use axum::{
    extract::{FromRequestParts, Path, State},
    http::{header, request::Parts, StatusCode},
    Json,
};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{PgPool, Row};

// Har protected request par token se user pehchanta hai
pub struct CurrentUser {
    pub id: i64,
    pub name: String,
    pub role: String,
    token_hash: String,
}

impl FromRequestParts<PgPool> for CurrentUser {
    type Rejection = Reply;

    async fn from_request_parts(parts: &mut Parts, db: &PgPool) -> Result<Self, Reply> {
        let denied = || reply(StatusCode::UNAUTHORIZED, "Dobara login karein");
        let token = parts
            .headers
            .get(header::AUTHORIZATION)
            .and_then(|v| v.to_str().ok())
            .and_then(|v| v.strip_prefix("Bearer "))
            .ok_or_else(denied)?;
        let token_hash = hex(&Sha256::digest(token.as_bytes()));

        let row = sqlx::query(
            "SELECT u.id, u.name, u.role FROM sessions s
             JOIN users u ON u.id = s.user_id
             WHERE s.token_hash = $1 AND s.expires_at > now() AND u.status = 'Active'",
        )
        .bind(&token_hash)
        .fetch_optional(db)
        .await
        .map_err(fail)?
        .ok_or_else(denied)?;

        Ok(Self {
            id: row.get("id"),
            name: row.get("name"),
            role: row.get("role"),
            token_hash,
        })
    }
}

fn owner_only(user: &CurrentUser) -> Result<(), Reply> {
    if user.role == "Owner" {
        Ok(())
    } else {
        Err(reply(StatusCode::FORBIDDEN, "Sirf Owner ke liye"))
    }
}

pub async fn me(user: CurrentUser) -> Json<Value> {
    Json(json!({ "id": user.id, "name": user.name, "role": user.role }))
}

pub async fn logout(State(db): State<PgPool>, user: CurrentUser) -> ApiResult {
    sqlx::query("DELETE FROM sessions WHERE token_hash = $1")
        .bind(&user.token_hash)
        .execute(&db).await.map_err(fail)?;
    Ok(reply(StatusCode::OK, "Logout ho gaya"))
}

pub async fn list(State(db): State<PgPool>, user: CurrentUser) -> Result<Json<Value>, Reply> {
    owner_only(&user)?;
    let rows = sqlx::query(
        "SELECT id, name, email, role, requested_role, status FROM users ORDER BY id",
    )
    .fetch_all(&db).await.map_err(fail)?;

    let users: Vec<Value> = rows.iter().map(|r| json!({
        "id": r.get::<i64, _>("id"),
        "name": r.get::<String, _>("name"),
        "email": r.get::<String, _>("email"),
        "role": r.get::<String, _>("role"),
        "requested": r.get::<Option<String>, _>("requested_role"),
        "status": r.get::<String, _>("status"),
    })).collect();
    Ok(Json(json!(users)))
}

#[derive(Deserialize)]
pub struct Approve {
    role: String,
}

pub async fn approve(
    State(db): State<PgPool>,
    user: CurrentUser,
    Path(id): Path<i64>,
    Json(input): Json<Approve>,
) -> ApiResult {
    owner_only(&user)?;
    if !["Employee", "Manager"].contains(&input.role.as_str()) {
        return Err(reply(StatusCode::BAD_REQUEST, "Role sahi nahi"));
    }
    let done = sqlx::query(
        "UPDATE users SET role = $1, status = 'Active' WHERE id = $2 AND status = 'Pending'",
    )
    .bind(&input.role)
    .bind(id)
    .execute(&db).await.map_err(fail)?;

    if done.rows_affected() == 0 {
        return Err(reply(StatusCode::NOT_FOUND, "Pending user nahi mila"));
    }
    Ok(reply(StatusCode::OK, "User approve ho gaya"))
}