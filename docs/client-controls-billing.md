# Client controls and billing

Open TechOps > Clients > a client > **Client dashboard controls**.

- **Client view** switches save immediately, with revision checking and an audit trail. Existing client sections default on; billing defaults off.
- **Membership & invoices** lets staff configure a custom monthly amount or choose a real Square catalog item/monthly subscription plan. Link the correct existing Square customer explicitly to display invoices. An existing subscription can also be linked.
- Save the membership, then enable Billing in Client view. Invoice links open Square's own payment page.
- Freeze blocks dashboard operational tools and their APIs; enabled billing and support remain available. Restore with the same switch. Existing profiles refresh permissions on focus and every 30 seconds. Server checks apply on each request.
- Freeze does not cancel subscriptions, stop external phone agents, disable public websites, or reverse operations already underway. Rue checks access before starting queued work.

## Sources and payment accuracy

Square is read-only from this application: no enrollment, invoice creation, charge creation, cancellation, or price modification endpoints are implemented. Selecting a catalog item establishes a membership reference; it does not convert a one-time item into a Square subscription. Actual charges, payment methods, and unpaid balances come from Square invoices. Multi-phase/variable prices remain unspecified until the invoice supplies them.

Manual dates are clearly marked planned dates, not unpaid invoices. The original monthly anchor is retained across short months. Overdue status requires an UNPAID or PARTIALLY_PAID invoice installment, a known positive remaining amount, and a due date before today in the invoice timezone. Active subscriptions are not evidence of payment. Provider outages show errors and no cached paid/overdue claims.

One Square customer can be linked to only one client. Invoice/subscription reads verify the saved customer and configured location. Customer identifiers and billing assignments are server-only; clients cannot write settings or supply another client ID.

## Deployment

Server environment: SQUARE_ACCESS_TOKEN, SQUARE_LOCATION_ID. API version: 2026-08-19. Production is the default; SQUARE_ENVIRONMENT=sandbox is only for an explicitly isolated sandbox deployment.

1. Apply 20260908100755_client_dashboard_controls_billing before deploying code. It adds private settings and audit tables without changing existing client views.
2. Deploy code, which projects safe integration fields through /api/client/workspace.
3. Apply 20260908102924_enforce_client_dashboard_access immediately after deployment. This enforces row policies and replaces client-mutable staff claims.

Both migrations were checked in a rolled-back transaction against the actual dashboard schema. Do not redeploy old client code that reads integration credentials directly after step 3; forward-fix or deploy a version using the workspace endpoint.

Validation: npm run test:client-controls, npm run build; local isolated browser checks across all industry labels, control saving, billing visibility, freeze, direct links and mobile layouts. No real customer memberships, invoices, or charges were changed during validation.
