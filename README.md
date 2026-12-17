# Village Desk Lite

**Open-Source Municipal 3-1-1 Intake & Service Request Core (Apache 2.0)**

Village Desk Lite is a lightweight, self-hostable municipal 3-1-1 service request core built with Node.js, Express, and embedded SQLite (`node:sqlite`). It gives cities, towns, and civic IT teams a clean baseline for resident service intake, public ticket tracking, department assignment, and CSV reporting with zero proprietary lock-in.

## Features

- **Resident 3-1-1 Service Request Intake:** Clean web form and REST API (`POST /api/requests`) with synthetic civic categories, priorities, and street locations.
- **Public Ticket Status Tracker:** Residents can look up ticket progress by ID (`GET /api/requests/:ticketId`) without creating an account.
- **Department Assignment Queue:** Filterable staff queue (`GET /api/requests`, `PATCH /api/requests/:ticketId`) for routing requests to municipal departments and updating status.
- **CSV Reporting Export:** One-click RFC 4180 CSV export (`GET /api/requests.csv`) with formula-injection protection.
- **Health & Container Ready:** `GET /health` probe, rootless `Dockerfile`, and `docker-compose.yml` with persistent SQLite storage.

## Quick Start

### Local (Node.js 22.13+ / 24 LTS)

```bash
npm install
npm start
```

Open `http://localhost:3001`.

### Run Automated Smoke Tests

```bash
npm test
```

### Docker Compose (Rootless)

```bash
docker compose up --build
```

## Lite vs. Enterprise

| Capability | Village Desk Lite (Apache 2.0) | Village Desk Enterprise (Agints.com) |
| :--- | :---: | :---: |
| Resident 3-1-1 Web Intake & REST API | Included | Included |
| Public Ticket Status Tracker | Included | Included |
| Basic Department Assignment & Status Queue | Included | Included |
| SQLite Local Persistence & CSV Export | Included | Included |
| Rootless Docker & Health Check Endpoint | Included | Included |
| AI Voice & Multilingual Omnichannel Triage | — | Enterprise |
| GIS / ArcGIS & Municipal ERP Connectors | — | Enterprise |
| Enterprise SSO / SAML / SCIM & Granular RBAC | — | Enterprise |
| SLA Escalation Rules & Automated Field Dispatch | — | Enterprise |
| Dual-Region Failover & 24/7/365 Managed SLA | — | Enterprise |

Learn more about Village Desk Enterprise at [agints.com](https://agints.com).

## Security

Please report security vulnerabilities responsibly at [https://agints.com/security/](https://agints.com/security/). See [SECURITY.md](./SECURITY.md) for details.

## License

Licensed under the [Apache License, Version 2.0](./LICENSE). Copyright 2026 GESHA LLC (d/b/a Agints.com).
