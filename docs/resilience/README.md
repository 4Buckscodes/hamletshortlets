# HAMLET resilience: start here

This folder puts the [Master Engineering Directive](DIRECTIVE.md) into practice.

| If you need to... | Open |
|---|---|
| See what could hurt HAMLET and where each risk stands | [RESILIENCE_REGISTER.md](RESILIENCE_REGISTER.md) |
| Know who we depend on and how we would leave them | [DEPENDENCY_REGISTER.md](DEPENDENCY_REGISTER.md) |
| Set up backups, or recover the database | [BACKUP_AND_RESTORE.md](BACKUP_AND_RESTORE.md) |
| Know when the site is down, and what to do first | [MONITORING.md](MONITORING.md) |
| Find a payment HAMLET missed | [PAYMENT_RECONCILIATION.md](PAYMENT_RECONCILIATION.md) |
| Add or remove a person, rotate a key, handle a lost account | [ACCESS_AND_CONTINUITY.md](ACCESS_AND_CONTINUITY.md) |
| Rebuild the configuration elsewhere | [ENVIRONMENT_VARIABLES.md](ENVIRONMENT_VARIABLES.md) |

## Rhythm

| When | What | Who |
|---|---|---|
| Daily, once live payments start | Run the payment reconciliation | Owner to name |
| Weekly | Check that yesterday's backup exists and the restore drill is green | Owner to name |
| Monthly | Update the resilience register | Owner to name |
| Quarterly | Restore a real backup into an isolated project; review who has access | Owner to name |
| Yearly | Rotate credentials; re-check dependency exit routes and contracts | Owner to name |

This repository is public. Live weaknesses, account details and evidence that names them belong in the owner's
private register, not here.
