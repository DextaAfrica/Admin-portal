# Ops and Admin portal isolation

Ops and Admin run as separate production services in `docker-compose.prod.yml`.
Each service has its own database URL and volume, application secret, Go backend
URL/JWT signing secret, explicit Go backend service-module grants, SMTP settings, object storage credentials/bucket, uploads,
and portal scoped authentication cookie. `PORTAL_MODE` also rejects a request
whose host is routed to the wrong service.

Configure the reverse proxy to send `ops.*` only to port `3001` and `admin.*`
only to port `3002`. Do not point both hosts at the legacy single `app` service.
Provide the `OPS_*` and `ADMIN_*` variables listed in `.env.example` separately;
use different production database instances and credentials, backend deployments,
mail credentials, storage buckets, and secrets. The SQLite volume defaults are
separate for isolated deployments, but managed database instances are recommended.

The two databases use the same Prisma schema, but are initialized and persisted
independently. Existing records in a previous shared database are not copied or
deleted automatically. Migrate only reviewed records to the correct database
before switching production traffic. Keep a protected backup of the old database
until that migration is verified.

The Admin provisioning API no longer creates Ops accounts. Ops identities must
be created in the Ops deployment. Cross-portal session transfer tickets have been
removed; the legacy SSO endpoint only redirects to that portal's login page.
