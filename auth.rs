use argon2::{
    password_hash::{
        rand_core::{OsRng, RngCore},
        PasswordHash, PasswordHasher, PasswordVerifier, SaltString,
    },
    Argon2,
};
use axum::{extract::State, http::StatusCode, Json};
use serde::Deserialize;
use serde_json::{json, Value};
use sha2::{Digest, Sha256};
use sqlx::{PgPool, Row};

pub type Reply = (StatusCode, Json<Value>);
pub type ApiResult = Result<Reply, Reply>;

pub fn reply(code: StatusCode, message: &str) -> Reply {
    (code, Json(json!({ "message": message })))
}

pub fn fail<E: std::fmt::Display>(e: E) -> Reply {
    eprintln!("Server error: {e}");
    reply(StatusCode::INTERNAL_SERVER_ERROR, "Server error")
}

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

#[derive(Deserialize)]
pub struct Signup {
    name: String,
    email: String,
    password: String,
    role: String,
}

#[derive(Deserialize)]
pub struct Login {
    email: String,
    password: String,
    role: String,
}

pub async fn signup(State(db): State<PgPool>, Json(input): Json<Signup>) -> ApiResult {
    let name = input.name.trim().to_string();
    let email = input.email.trim().to_lowercase();
    if name.is_empty()
        || !email.contains('@')
        || input.password.len() < 8
        || !["Employee", "Manager"].contains(&input.role.as_str())
    {
        return Err(reply(StatusCode::BAD_REQUEST, "Details sahi nahi hain"));
    }

    let password = input.password;
    let hash = tokio::task::spawn_blocking(move || {
        let salt = SaltString::generate(&mut OsRng);
        Argon2::default()
            .hash_password(password.as_bytes(), &salt)
            .map(|h| h.to_string())
    })
    .await
    .map_err(fail)?
    .map_err(fail)?;

    let mut tx = db.begin().await.map_err(fail)?;
    sqlx::query("LOCK TABLE users IN EXCLUSIVE MODE")
        .execute(&mut *tx).await.map_err(fail)?;
    let count: i64 = sqlx::query_scalar("SELECT count(*) FROM users")
        .fetch_one(&mut *tx).await.map_err(fail)?;

    // Pehla account Owner banta hai, baqi approval ka intezaar karte hain
    let first = count == 0;
    sqlx::query(
        "INSERT INTO users (name, email, password_hash, role, requested_role, status)
         VALUES ($1, $2, $3, $4, $5, $6)",
    )
    .bind(&name)
    .bind(&email)
    .bind(&hash)
    .bind(if first { "Owner" } else { "Employee" })
    .bind(if first { None } else { Some(input.role) })
    .bind(if first { "Active" } else { "Pending" })
    .execute(&mut *tx)
    .await
    .map_err(|e| match &e {
        sqlx::Error::Database(d) if d.is_unique_violation() => {
            reply(StatusCode::CONFLICT, "Is email ka account pehle se hai")
        }
        _ => fail(e),
    })?;
    tx.commit().await.map_err(fail)?;

    let message = if first { "Owner account ban gaya" } else { "Approval ka intezaar karein" };
    Ok(reply(StatusCode::CREATED, message))
}

pub async fn login(State(db): State<PgPool>, Json(input): Json<Login>) -> ApiResult {
    let wrong = || reply(StatusCode::UNAUTHORIZED, "Email, password ya role ghalat hai");

    let user = sqlx::query(
        "SELECT id, name, password_hash, role, status,
                coalesce(locked_until > now(), false) AS locked
         FROM users WHERE email = $1",
    )
    .bind(input.email.trim().to_lowercase())
    .fetch_optional(&db)
    .await
    .map_err(fail)?
    .ok_or_else(wrong)?;

    if user.get::<bool, _>("locked") {
        return Err(reply(
            StatusCode::TOO_MANY_REQUESTS,
            "Zyada galat koshishen. 15 minute baad try karein",
        ));
    }

    let id: i64 = user.get("id");
    let stored: String = user.get("password_hash");
    let password = input.password;
    let valid = tokio::task::spawn_blocking(move || {
        PasswordHash::new(&stored)
            .map(|h| Argon2::default().verify_password(password.as_bytes(), &h).is_ok())
            .unwrap_or(false)
    })
    .await
    .map_err(fail)?;

    if !valid {
        // 5vi galat koshish par 15 minute ka lock
        sqlx::query(
            "UPDATE users SET
               failed_attempts = CASE WHEN failed_attempts >= 4 THEN 0
                                      ELSE failed_attempts + 1 END,
               locked_until = CASE WHEN failed_attempts >= 4
                                   THEN now() + interval '15 minutes'
                                   ELSE locked_until END
             WHERE id = $1",
        )
        .bind(id)
        .execute(&db)
        .await
        .map_err(fail)?;
        return Err(wrong());
    }

    let role: String = user.get("role");
    if role != input.role {
        return Err(wrong());
    }
    if user.get::<String, _>("status") != "Active" {
        return Err(reply(StatusCode::FORBIDDEN, "Account abhi approve nahi hua"));
    }

    sqlx::query("UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = $1")
        .bind(id)
        .execute(&db)
        .await
        .map_err(fail)?;

    let mut bytes = [0u8; 32];
    OsRng.fill_bytes(&mut bytes);
    let token = hex(&bytes);

    sqlx::query(
        "INSERT INTO sessions (token_hash, user_id, expires_at)
         VALUES ($1, $2, now() + interval '12 hours')",
    )
    .bind(hex(&Sha256::digest(token.as_bytes())))
    .bind(id)
    .execute(&db)
    .await
    .map_err(fail)?;

    let name: String = user.get("name");
    Ok((StatusCode::OK, Json(json!({ "token": token, "name": name, "role": role }))))
}