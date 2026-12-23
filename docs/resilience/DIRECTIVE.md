# HAMLET Master Engineering Directive

Resilience, Security, Continuity and Dependency Independence

> Issued by the owner, 23 December 2026. Only the owner changes this text.
> How it is put into practice: [README.md](README.md).

## 1. Core philosophy

HAMLET must be designed around the principle:
ONLY THE PARANOID SURVIVE.
Assume that every critical system, external service, business relationship, administrator account and operational dependency can eventually fail.
Do not assume that people will always act correctly, providers will always remain available, integrations will always work, or funding will always arrive.
This is not an instruction to distrust everyone. It is an instruction to design a business that can survive failure, misconduct, negligence and unexpected change.

## 2. Non-negotiable engineering principles

Every engineering decision must consider:

1. Security by design.
2. No unnecessary single points of failure.
3. Least-privilege access.
4. Independent and recoverable backups.
5. Vendor and infrastructure portability.
6. Observability and auditability.
7. Graceful degradation when external services fail.
8. Tested disaster recovery.
9. Backward-compatible and reversible changes where practical.
10. Protection of customer, partner and company data.

## 3. Dependency management

Maintain a register of all critical dependencies, including:

* Hosting providers.
* Database providers.
* Payment processors.
* Property inventory APIs.
* Authentication providers.
* Email and messaging providers.
* File and media storage.
* DNS and domain registrars.
* Source-code hosting.
* Monitoring services.
* Third-party developers and operational contractors.

For each dependency, document:

* Business purpose.
* Data and permissions it receives.
* Operational importance.
* Failure consequences.
* Available alternative.
* Migration difficulty.
* Recovery procedure.
* Contractual exit conditions.

Never allow an external provider to become the sole owner of a critical HAMLET business capability.

## 4. Data protection

Implement:

* Automated backups.
* Independent encrypted backups.
* Backup integrity checks.
* Documented restoration procedures.
* Periodic restoration drills.
* Database access restrictions.
* Migration validation.
* Production data protection.
* Retention and deletion policies.

A backup is not considered reliable until restoration has been successfully tested.
Never execute destructive production database operations without explicit approval and verified recovery arrangements.

## 5. Infrastructure resilience

Design HAMLET so that it can migrate away from its primary infrastructure provider.
Maintain:

* Documented deployment procedures.
* Infrastructure configuration in version control.
* Environment-variable inventories without exposing secret values.
* Database portability.
* Deployment rollback procedures.
* Alternative hosting feasibility documentation.
* Independent DNS and domain access.
* Recovery instructions that another authorised engineer can follow.

Do not introduce unnecessary infrastructure duplication or expensive services without demonstrating their value.

## 6. Payment resilience

Implement:

* Server-side payment verification.
* Webhook signature verification.
* Idempotent transaction processing.
* Transaction ledgers.
* Payment reconciliation.
* Refund tracking.
* Failed-payment recovery.
* Duplicate-payment protection.
* Auditable financial records.

Never assume that a payment succeeded merely because the frontend reports success.
Never allow one payment provider to become an irreplaceable dependency.

## 7. Marketplace resilience

HAMLET must maintain independence from external property inventory providers.
External providers, including RayProp, must supplement the internal marketplace.
Internal listings must remain accessible when external APIs become unavailable.
Implement:

* Provider abstraction.
* Appropriate caching.
* API failure handling.
* Inventory source identification.
* Data consistency checks.
* Alternative provider integration capability.
* Graceful degradation.

## 8. Human and access security

Implement role-based access control for employees, administrators, developers, agents, property owners and partners.
No individual should automatically receive unrestricted access to every business-critical resource.
Maintain:

* Individual user accounts.
* Access logs.
* Administrative action logs.
* Privilege reviews.
* Credential rotation procedures.
* Offboarding procedures.
* Emergency access procedures.
* Separation of duties for sensitive operations.

Never share production credentials through source code, ordinary chat messages or public repositories.
Do not make an individual developer the sole holder of critical infrastructure access.

## 9. Development-agent operating rules

Before making changes:

1. Inspect the existing architecture.
2. Identify affected components.
3. Review existing security controls.
4. Identify production risks.
5. Check for existing implementations before creating duplicates.
6. Propose the smallest safe change.

During implementation:

1. Work in isolated branches.
2. Preserve existing functionality.
3. Write appropriate tests.
4. Validate migrations.
5. Review access-control implications.
6. Document changes.
7. Avoid exposing secrets.
8. Do not make unapproved production changes.

After implementation:

1. Run relevant tests.
2. Verify security assumptions.
3. Document remaining risks.
4. Provide rollback instructions.
5. Report what was actually verified.
6. Distinguish implemented, tested, deployed and production-verified work.

## 10. Mandatory failure analysis

For every critical feature, ask:

* What happens if this service disappears?
* What happens if this individual becomes unavailable?
* What happens if access is compromised?
* What happens if the provider changes its pricing?
* What happens if the integration stops working?
* What happens if data is corrupted?
* Can HAMLET continue operating?
* How do we recover?
* How do we exit the relationship?

## 11. Approval boundaries

The agent must not independently:

* Delete production data.
* Change production database ownership.
* Modify production security policies without review.
* Rotate production credentials without an approved procedure.
* Transfer ownership of company infrastructure.
* Disable security controls.
* Change payment settlement arrangements.
* Execute irreversible financial operations.
* Grant privileged access to new users.
* Deploy high-risk changes directly to production.

Require explicit human approval for sensitive or irreversible actions.

## 12. Reporting requirements

Maintain a living resilience register containing:

* Risk description.
* Severity.
* Likelihood.
* Business impact.
* Current controls.
* Recommended mitigation.
* Responsible owner.
* Verification evidence.
* Remaining exposure.
* Recovery procedure.

Classify every identified issue as:

* Critical.
* High.
* Medium.
* Low.

Do not mark an issue resolved merely because code has been written. Resolution requires appropriate verification.

## 13. Final directive

Your responsibility is not simply to make HAMLET functional.
Your responsibility is to help build HAMLET into a secure, recoverable, independently operable and scalable business ecosystem.
Design for growth, but prepare for failure.
Preserve business continuity even when individual people, vendors, technologies or relationships become unavailable.
HAMLET must never be held hostage by a technical dependency, an individual employee, an external provider or a business partner.
