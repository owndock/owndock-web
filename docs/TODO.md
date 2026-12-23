# Open validation work

Use the [capability matrix](BACKEND_CAPABILITY_MATRIX.md) for implemented behavior and [delivery acceptance](DELIVERY_ACCEPTANCE.md) for local evidence. Keep production evidence tied to the candidate commit, images, topology and review identity. The backend defines the gates in `docs/release-readiness.md` and `docs/production-evidence.md`.

## Observability and incidents

- [ ] Monitoring — measure query latency, load limits and failure behavior on the target Prometheus topology.
- [ ] Traces — verify Tempo under load, object-storage outage and isolated restore with known samples.
- [ ] Logs — verify Agent collection, redaction, tenant isolation, live tail, replica failover and Loki recovery on the target storage provider.
- [ ] Notifications — verify endpoint ownership, actual delivery, retries, deduplication and recovery using approved destinations. Include Feishu, DingTalk and WeCom where configured.
- [ ] Alerts — test evaluator and notifier lease takeover under load and confirm provider outages cannot falsely resolve incidents.

## Delivery and release

- [ ] Registry — run TLS, concurrent uploads, replica loss, S3 outage and coupled MongoDB/Registry restore tests with customer-equivalent DNS, certificates and storage.
- [ ] Release — execute the complete customer-equivalent matrix, including native architectures, installation, upgrade, rollback and disaster recovery. Archive reviewed reports and validate the signed manifest before claiming production readiness.
