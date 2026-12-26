use crate::{
    auth::{fail, reply, Reply},
    users::CurrentUser,
};
use axum::{extract::State, http::StatusCode, Json};
use serde_json::{json, Value};
use sqlx::{PgPool, Row};

async fn by_stage(db: &PgPool, user: &CurrentUser) -> Result<Vec<Value>, Reply> {
    let rows = sqlx::query(
        "SELECT stage, coalesce(sum(value), 0)::bigint AS total FROM deals
         WHERE ($1 OR owner_id = $2) GROUP BY stage",
    )
    .bind(user.role != "Employee")
    .bind(user.id)
    .fetch_all(db).await.map_err(fail)?;

    Ok(rows.iter().map(|r| json!({
        "stage": r.get::<String, _>("stage"),
        "total": r.get::<i64, _>("total"),
    })).collect())
}

pub async fn dashboard(State(db): State<PgPool>, user: CurrentUser) -> Result<Json<Value>, Reply> {
    let r = sqlx::query(
        "SELECT
          (SELECT coalesce(sum(value), 0)::bigint FROM deals
            WHERE ($1 OR owner_id = $2) AND stage NOT IN ('Won','Lost')) AS open_pipeline,
          (SELECT coalesce(sum(value), 0)::bigint FROM deals
            WHERE ($1 OR owner_id = $2) AND stage = 'Won') AS won,
          (SELECT count(*) FROM leads
            WHERE ($1 OR owner_id = $2) AND status = 'New') AS new_leads,
          (SELECT count(*) FROM activities
            WHERE ($1 OR owner_id = $2) AND status = 'Open' AND due < CURRENT_DATE) AS overdue",
    )
    .bind(user.role != "Employee")
    .bind(user.id)
    .fetch_one(&db).await.map_err(fail)?;

    Ok(Json(json!({
        "open_pipeline": r.get::<i64, _>("open_pipeline"),
        "won": r.get::<i64, _>("won"),
        "new_leads": r.get::<i64, _>("new_leads"),
        "overdue": r.get::<i64, _>("overdue"),
        "by_stage": by_stage(&db, &user).await?,
    })))
}

pub async fn reports(State(db): State<PgPool>, user: CurrentUser) -> Result<Json<Value>, Reply> {
    if user.role == "Employee" {
        return Err(reply(StatusCode::FORBIDDEN, "Sirf Manager aur Owner ke liye"));
    }
    let rows = sqlx::query(
        "SELECT u.name, coalesce(sum(d.value), 0)::bigint AS total
         FROM users u LEFT JOIN deals d ON d.owner_id = u.id AND d.stage = 'Won'
         WHERE u.status = 'Active' GROUP BY u.id, u.name ORDER BY total DESC",
    )
    .fetch_all(&db).await.map_err(fail)?;

    let people: Vec<Value> = rows.iter().map(|r| json!({
        "name": r.get::<String, _>("name"),
        "total": r.get::<i64, _>("total"),
    })).collect();

    Ok(Json(json!({ "by_stage": by_stage(&db, &user).await?, "won_by_person": people })))
}