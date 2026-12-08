// The Ops deployment has its own user database and an Ops-only provisioning URL.
// Shared implementation executes with the Ops service's isolated runtime config.
export { dynamic, GET, POST } from "@/app/api/it/provision/route";
