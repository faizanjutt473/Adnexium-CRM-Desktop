# AdNexium CRM: Requirements

## Computer
- Windows 10 or 11 (64-bit)
- Microsoft Edge WebView2 Runtime
- PostgreSQL (the project was set up with version 18)

## To run the packaged files
- AdNexium CRM setup installer
- server.exe with a .env file containing DATABASE_URL
- Microsoft Visual C++ Redistributable, if Windows reports a missing VCRUNTIME file

## To build from source
- Rust (tested with 1.101.0) and Cargo
- Visual Studio Build Tools with "Desktop development with C++"
- Tauri CLI 2

## Server crates
axum 0.8, tokio 1, sqlx 0.8, serde 1, serde_json 1, argon2 0.5, password-hash 0.5, sha2 0.10, dotenvy 0.15, tower-http 0.6
