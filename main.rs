mod auth;
mod deals;
mod leads;
mod records;
mod reports;
mod users;

use axum::{
    extract::State,
    http::{header, request::Parts, HeaderValue, Method, StatusCode},
    routing::{get, post, put},
    Router,
};
use sqlx::{postgres::PgPoolOptions, PgPool};
use tower_http::cors::{AllowOrigin, CorsLayer};

fn cors() -> CorsLayer {
    let origin = AllowOrigin::predicate(|origin: &HeaderValue, _: &Parts| {
        let o = origin.as_bytes();
        // Installed Windows app
        o == b"http://tauri.localhost"
            // Sirf development (debug build) mein local dev server
            || (cfg!(debug_assertions)
                && (o.starts_with(b"http://127.0.0.1:") || o.starts_with(b"http://localhost:")))
    });
    CorsLayer::new()
        .allow_origin(origin)
        .allow_methods([Method::GET, Method::POST, Method::PUT])
        .allow_headers([header::AUTHORIZATION, header::CONTENT_TYPE])
}

#[tokio::main]
async fn main() -> Result<(), Box<dyn std::error::Error>> {
    dotenvy::dotenv().ok();
    let url = std::env::var("DATABASE_URL")?;
    let pool = PgPoolOptions::new().max_connections(5).connect(&url).await?;

    let app = Router::new()
        .route("/health", get(health))
        .route("/signup", post(auth::signup))
        .route("/login", post(auth::login))
        .route("/me", get(users::me))
        .route("/logout", post(users::logout))
        .route("/users", get(users::list))
        .route("/users/{id}/approve", post(users::approve))
        .route("/leads", get(leads::list).post(leads::create))
        .route("/leads/{id}", put(leads::update))
        .route("/leads/{id}/convert", post(leads::convert))
        .route("/deals", get(deals::list).post(deals::create))
        .route("/deals/{id}", put(deals::update))
        .route("/records/{kind}", get(records::list).post(records::create))
        .route("/records/{kind}/{id}", put(records::update))
        .route("/dashboard", get(reports::dashboard))
        .route("/reports", get(reports::reports))
        .layer(cors())
        .with_state(pool);
    let listener = tokio::net::TcpListener::bind("127.0.0.1:3000").await?;
    println!("API chal rahi hai: http://127.0.0.1:3000");
    axum::serve(listener, app).await?;
    Ok(())
}

async fn health(State(db): State<PgPool>) -> (StatusCode, &'static str) {
    match sqlx::query("SELECT 1").execute(&db).await {
        Ok(_) => (StatusCode::OK, "API aur database theek hain"),
        Err(_) => (StatusCode::SERVICE_UNAVAILABLE, "Database se connection nahi"),
    }
}