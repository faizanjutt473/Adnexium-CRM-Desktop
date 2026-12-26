<div align="center">

# AdNexium CRM

**A role-based desktop CRM for Windows, built with Tauri, Rust and PostgreSQL**

![Tauri](https://img.shields.io/badge/Tauri-2-24C8DB) ![Rust](https://img.shields.io/badge/Rust-Axum-000000) ![PostgreSQL](https://img.shields.io/badge/PostgreSQL-database-4169E1) ![Platform](https://img.shields.io/badge/Platform-Windows-0078D6)

</div>

## Preview

| Sign in | Dashboard |
|---|---|
| ![Sign in](docs/images/login.png) | ![Dashboard](docs/images/dashboard.png) |
| **Sales pipeline** | **Dark mode** |
| ![Pipeline](docs/images/pipeline.png) | ![Dark mode](docs/images/dark-mode.png) |

*Screens show sample data.*

## Features

- Dashboard with pipeline value, won value, new leads and overdue activities
- Drag-and-drop sales pipeline with board and list views
- Leads with one-click conversion to deals
- Accounts, contacts and activities with search, pagination and CSV export
- Reports for Managers and the Owner
- Light and dark mode

## Roles

| Role | Access |
|---|---|
| Employee | Own records |
| Manager | Team records and reports |
| Owner | Team records, reports and user approval |

## Architecture

![Architecture](docs/images/architecture.png)

## Security

- Argon2 password hashing
- 15-minute account lock after 5 wrong passwords
- Session tokens expire after 12 hours and are stored hashed in the database
- Server-side role checks and restricted CORS

## Project structure

```
adnexium-crm/
├── src/          # Frontend (HTML, CSS, JavaScript)
├── src-tauri/    # Desktop shell
├── server/       # Rust REST API
├── docs/images/  # README images
└── database.sql  # Database schema
```

## Getting started

**Requirements:** Rust, Visual Studio C++ Build Tools, PostgreSQL, WebView2.

1. Create a database named `adnexium_crm` and run `database.sql` on it.
2. Create `server/.env`:
   ```
   DATABASE_URL=postgres://postgres:YOUR_PASSWORD@localhost:5432/adnexium_crm
   ```
3. Start the API:
   ```bash
   cd server
   cargo run --release
   ```
4. In a second terminal, from the project root:
   ```bash
   cargo install tauri-cli --version "^2" --locked
   cargo tauri dev
   ```
5. Sign up. The first account becomes the Owner.

To build the installer: `cargo tauri build --bundles nsis`

## Current limitations

This version is designed for a single computer. Team use still needs central hosting, HTTPS, secure token storage (Windows Credential Manager), backups, record deletion and password reset.

## Author

**Muhammad Faizan Farooq** · [github.com/faizanjutt473](https://github.com/faizanjutt473)
