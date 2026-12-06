"""MCP tool definitions.  Each tool wraps an existing REST handler via ``McpRuntime.run``."""

from __future__ import annotations

from typing import Annotated, Any, Literal

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp.types import ToolAnnotations
from pydantic import Field

from backend.mcp_http.runtime import MAX_ROWS, McpRuntime, dump
from backend.routers import (
    buckets,
    dashboard,
    insurances,
    owners,
    providers_categories,
    search,
    subscriptions,
)

READ_ONLY = ToolAnnotations(readOnlyHint=True, openWorldHint=False)
CREATE = ToolAnnotations(
    readOnlyHint=False, destructiveHint=False, idempotentHint=False, openWorldHint=False
)
UPDATE = ToolAnnotations(
    readOnlyHint=False, destructiveHint=False, idempotentHint=True, openWorldHint=False
)
DESTRUCTIVE = ToolAnnotations(
    readOnlyHint=False, destructiveHint=True, idempotentHint=True, openWorldHint=False
)

BucketId = Annotated[str, Field(description="Bucket id from list_buckets.")]
Interval = Literal["daily", "weekly", "monthly", "quarterly", "half-year", "yearly"]
Date = Annotated[
    str | None, Field(description="ISO date YYYY-MM-DD (e.g. 2026-03-14).", max_length=10)
]
Confirm = Annotated[
    bool, Field(description="Must be true. Ask the user for explicit confirmation first.")
]


def _limit(rows: list[Any], what: str) -> dict[str, Any]:
    total = len(rows)
    return {
        "items": rows[:MAX_ROWS],
        "total": total,
        "truncated": total > MAX_ROWS,
        **({"hint": f"Only the first {MAX_ROWS} {what} are shown."} if total > MAX_ROWS else {}),
    }


def _need_confirm(confirm: bool, what: str) -> None:
    if confirm is not True:
        raise ToolError(
            f"Not deleted: {what} is permanent. Ask the user to confirm, then call again with "
            "confirm=true."
        )


def _fields(**kw: Any) -> dict[str, Any]:
    return {k: v for k, v in kw.items() if v is not None}


def register(server: MCPServer, rt: McpRuntime) -> None:
    # ------------------------------------------------------------------ read
    @server.tool(
        name="get_overview",
        description=(
            "Entry point. Returns the signed-in user, today's date and the buckets they can "
            "access (id, name). Call this first: every other tool needs a bucket_id from here."
        ),
        annotations=READ_ONLY,
    )
    async def get_overview() -> dict[str, Any]:
        from datetime import date

        ident = rt.identity()
        rows = await rt.run(buckets.list_buckets)
        return {
            "user": {"username": ident.user.username, "is_admin": ident.user.is_admin},
            "today": date.today().isoformat(),
            "buckets": dump(rows),
        }

    @server.tool(
        name="list_buckets",
        description="List the buckets (groups of subscriptions/insurances) the user can access.",
        annotations=READ_ONLY,
    )
    async def list_buckets() -> dict[str, Any]:
        return _limit(dump(await rt.run(buckets.list_buckets)), "buckets")

    @server.tool(
        name="list_subscriptions",
        description=(
            "List all subscriptions in a bucket, sorted by name: id, provider, interval, "
            "last payment date (recurring_date), end_date, amount, currency, category, owner."
        ),
        annotations=READ_ONLY,
    )
    async def list_subscriptions(bucket_id: BucketId) -> dict[str, Any]:
        rows = await rt.run(subscriptions.list_subscriptions, bucket_id=bucket_id)
        return _limit(dump(rows), "subscriptions")

    @server.tool(
        name="get_subscription",
        description="Get one subscription with its attachment metadata.",
        annotations=READ_ONLY,
    )
    async def get_subscription(bucket_id: BucketId, subscription_id: str) -> dict[str, Any]:
        row = await rt.run(
            subscriptions.get_subscription, bucket_id=bucket_id, sub_id=subscription_id
        )
        return dump(row)

    @server.tool(
        name="get_subscription_history",
        description="Change history of a subscription (who changed which field, old/new value).",
        annotations=READ_ONLY,
    )
    async def get_subscription_history(
        bucket_id: BucketId, subscription_id: str
    ) -> dict[str, Any]:
        rows = await rt.run(
            subscriptions.get_subscription_history, bucket_id=bucket_id, sub_id=subscription_id
        )
        return _limit(dump(rows), "history entries")

    @server.tool(
        name="list_insurances",
        description="List all insurance policies in a bucket (insurer, policy number, premium).",
        annotations=READ_ONLY,
    )
    async def list_insurances(bucket_id: BucketId) -> dict[str, Any]:
        rows = await rt.run(insurances.list_insurances, bucket_id=bucket_id)
        return _limit(dump(rows), "insurances")

    @server.tool(
        name="get_insurance",
        description="Get one insurance policy with its attachment metadata.",
        annotations=READ_ONLY,
    )
    async def get_insurance(bucket_id: BucketId, insurance_id: str) -> dict[str, Any]:
        row = await rt.run(
            insurances.get_insurance, bucket_id=bucket_id, insurance_id=insurance_id
        )
        return dump(row)

    @server.tool(
        name="get_insurance_history",
        description="Change history of an insurance policy.",
        annotations=READ_ONLY,
    )
    async def get_insurance_history(bucket_id: BucketId, insurance_id: str) -> dict[str, Any]:
        rows = await rt.run(
            insurances.get_insurance_history, bucket_id=bucket_id, insurance_id=insurance_id
        )
        return _limit(dump(rows), "history entries")

    @server.tool(
        name="get_dashboard",
        description=(
            "Cost summary over subscriptions and insurances: totals per category/bucket. "
            "mode='average' normalises every interval to a monthly average; mode='real' counts "
            "only items actually due in `month` (YYYY-MM, required for 'real')."
        ),
        annotations=READ_ONLY,
    )
    async def get_dashboard(
        mode: Annotated[Literal["average", "real"], Field(description="Calculation mode.")] = "average",
        month: Annotated[
            str | None, Field(description="YYYY-MM. Required when mode='real'.", pattern=r"^\d{4}-\d{2}$")
        ] = None,
        bucket_id: Annotated[str | None, Field(description="Restrict to one bucket.")] = None,
        category_id: Annotated[int | None, Field(description="Restrict to one category id.")] = None,
    ) -> dict[str, Any]:
        if mode == "real" and not month:
            raise ToolError("month (YYYY-MM) is required when mode='real'.")
        row = await rt.run(
            dashboard.get_dashboard,
            mode=mode,
            month=month,
            bucket_id=bucket_id,
            category_id=category_id,
        )
        return dump(row)

    @server.tool(
        name="get_yearly_dashboard",
        description="Real monthly cost totals for each month of a year.",
        annotations=READ_ONLY,
    )
    async def get_yearly_dashboard(
        year: Annotated[int, Field(ge=2000, le=2100)],
        bucket_id: Annotated[str | None, Field(description="Restrict to one bucket.")] = None,
    ) -> dict[str, Any]:
        return dump(
            await rt.run(dashboard.get_yearly_dashboard, year=year, bucket_id=bucket_id)
        )

    @server.tool(
        name="search",
        description=(
            "Case-insensitive substring search over bucket names and subscription names, "
            "providers and categories the user can access. Insurances are not searched."
        ),
        annotations=READ_ONLY,
    )
    async def search_tool(
        query: Annotated[str, Field(min_length=1, max_length=200)],
        limit: Annotated[int, Field(ge=1, le=100)] = 25,
    ) -> dict[str, Any]:
        return dump(await rt.run(search.search, q=query, limit=limit))

    @server.tool(
        name="list_categories",
        description="List all categories (shared by every bucket). Use names when creating items.",
        annotations=READ_ONLY,
    )
    async def list_categories() -> dict[str, Any]:
        return _limit(dump(await rt.run(providers_categories.list_categories)), "categories")

    @server.tool(
        name="list_owners",
        description="List the owners (people/household members) defined in a bucket.",
        annotations=READ_ONLY,
    )
    async def list_owners(bucket_id: BucketId) -> dict[str, Any]:
        return _limit(dump(await rt.run(owners.list_owners, bucket_id=bucket_id)), "owners")

    # ----------------------------------------------------------------- write
    @server.tool(
        name="create_subscription",
        description=(
            "Create a subscription. provider_name, category_name and owner_name are created on "
            "the fly when new. recurring_date is the date of the last/anchor payment; the next "
            "due date is derived from it and the interval. Amount is per interval, in `currency`."
        ),
        annotations=CREATE,
    )
    async def create_subscription(
        bucket_id: BucketId,
        name: Annotated[str, Field(min_length=1, max_length=200)],
        provider_name: Annotated[str, Field(min_length=1, max_length=200)],
        recurring_interval: Interval,
        amount: Annotated[float, Field(ge=0, le=1_000_000)],
        currency: Annotated[str, Field(min_length=3, max_length=3, description="ISO 4217, e.g. EUR")] = "EUR",
        recurring_date: Date = None,
        end_date: Date = None,
        category_name: Annotated[str | None, Field(max_length=100)] = None,
        owner_name: Annotated[str | None, Field(max_length=100)] = None,
    ) -> dict[str, Any]:
        body = subscriptions.SubscriptionCreate(
            name=name,
            provider_name=provider_name.strip(),
            recurring_interval=recurring_interval,
            amount=amount,
            currency=currency.upper(),
            recurring_date=recurring_date,
            end_date=end_date,
            category_name=category_name,
            owner_name=owner_name,
        )
        row = await rt.run(subscriptions.create_subscription, bucket_id=bucket_id, body=body)
        return dump(row)

    @server.tool(
        name="update_subscription",
        description=(
            "Change fields of a subscription. Only the fields you pass are changed; omitted "
            "fields stay as they are. Read the item first (get_subscription) so you do not "
            "overwrite values the user did not ask to change."
        ),
        annotations=UPDATE,
    )
    async def update_subscription(
        bucket_id: BucketId,
        subscription_id: str,
        name: Annotated[str | None, Field(min_length=1, max_length=200)] = None,
        provider_name: Annotated[str | None, Field(min_length=1, max_length=200)] = None,
        recurring_interval: Interval | None = None,
        amount: Annotated[float | None, Field(ge=0, le=1_000_000)] = None,
        currency: Annotated[str | None, Field(min_length=3, max_length=3)] = None,
        recurring_date: Date = None,
        end_date: Date = None,
        category_name: Annotated[str | None, Field(max_length=100)] = None,
        owner_name: Annotated[str | None, Field(max_length=100)] = None,
    ) -> dict[str, Any]:
        changes = _fields(
            name=name,
            provider_name=provider_name,
            recurring_interval=recurring_interval,
            amount=amount,
            currency=currency.upper() if currency else None,
            recurring_date=recurring_date,
            end_date=end_date,
            category_name=category_name,
            owner_name=owner_name,
        )
        if not changes:
            raise ToolError("Nothing to change: pass at least one field to update.")
        body = subscriptions.SubscriptionUpdate(**changes)
        row = await rt.run(
            subscriptions.update_subscription,
            bucket_id=bucket_id,
            sub_id=subscription_id,
            body=body,
        )
        return dump(row)

    @server.tool(
        name="create_insurance",
        description="Create an insurance policy. Amount is the premium per interval.",
        annotations=CREATE,
    )
    async def create_insurance(
        bucket_id: BucketId,
        name: Annotated[str, Field(min_length=1, max_length=200)],
        insurer: Annotated[str, Field(min_length=1, max_length=200)],
        recurring_interval: Interval,
        amount: Annotated[float, Field(ge=0, le=1_000_000)],
        currency: Annotated[str, Field(min_length=3, max_length=3)] = "EUR",
        policy_number: Annotated[str | None, Field(max_length=100)] = None,
        recurring_date: Date = None,
        end_date: Date = None,
        category_name: Annotated[str | None, Field(max_length=100)] = None,
        owner_name: Annotated[str | None, Field(max_length=100)] = None,
        notes: Annotated[str | None, Field(max_length=2000)] = None,
    ) -> dict[str, Any]:
        body = insurances.InsuranceCreate(
            name=name,
            insurer=insurer,
            recurring_interval=recurring_interval,
            amount=amount,
            currency=currency.upper(),
            policy_number=policy_number,
            recurring_date=recurring_date,
            end_date=end_date,
            category_name=category_name,
            owner_name=owner_name,
            notes=notes,
        )
        return dump(await rt.run(insurances.create_insurance, bucket_id=bucket_id, body=body))

    @server.tool(
        name="update_insurance",
        description="Change fields of an insurance policy. Only passed fields change.",
        annotations=UPDATE,
    )
    async def update_insurance(
        bucket_id: BucketId,
        insurance_id: str,
        name: Annotated[str | None, Field(min_length=1, max_length=200)] = None,
        insurer: Annotated[str | None, Field(min_length=1, max_length=200)] = None,
        recurring_interval: Interval | None = None,
        amount: Annotated[float | None, Field(ge=0, le=1_000_000)] = None,
        currency: Annotated[str | None, Field(min_length=3, max_length=3)] = None,
        policy_number: Annotated[str | None, Field(max_length=100)] = None,
        recurring_date: Date = None,
        end_date: Date = None,
        category_name: Annotated[str | None, Field(max_length=100)] = None,
        owner_name: Annotated[str | None, Field(max_length=100)] = None,
        notes: Annotated[str | None, Field(max_length=2000)] = None,
    ) -> dict[str, Any]:
        changes = _fields(
            name=name,
            insurer=insurer,
            recurring_interval=recurring_interval,
            amount=amount,
            currency=currency.upper() if currency else None,
            policy_number=policy_number,
            recurring_date=recurring_date,
            end_date=end_date,
            category_name=category_name,
            owner_name=owner_name,
            notes=notes,
        )
        if not changes:
            raise ToolError("Nothing to change: pass at least one field to update.")
        body = insurances.InsuranceUpdate(**changes)
        return dump(
            await rt.run(
                insurances.update_insurance,
                bucket_id=bucket_id,
                insurance_id=insurance_id,
                body=body,
            )
        )

    @server.tool(
        name="create_owner",
        description="Create an owner (person) in a bucket so items can be assigned to them.",
        annotations=CREATE,
    )
    async def create_owner(
        bucket_id: BucketId, name: Annotated[str, Field(min_length=1, max_length=100)]
    ) -> dict[str, Any]:
        body = owners.OwnerCreate(name=name)
        return dump(await rt.run(owners.create_owner, bucket_id=bucket_id, body=body))

    # ----------------------------------------------------------- destructive
    @server.tool(
        name="delete_subscription",
        description=(
            "Permanently delete a subscription including its attachments and history. "
            "Cannot be undone. Requires confirm=true after the user explicitly agreed."
        ),
        annotations=DESTRUCTIVE,
    )
    async def delete_subscription(
        bucket_id: BucketId, subscription_id: str, confirm: Confirm = False
    ) -> dict[str, Any]:
        _need_confirm(confirm, "deleting a subscription")
        await rt.run(
            subscriptions.delete_subscription, bucket_id=bucket_id, sub_id=subscription_id
        )
        return {"deleted": True, "subscription_id": subscription_id}

    @server.tool(
        name="delete_insurance",
        description=(
            "Permanently delete an insurance policy including attachments and history. "
            "Cannot be undone. Requires confirm=true after the user explicitly agreed."
        ),
        annotations=DESTRUCTIVE,
    )
    async def delete_insurance(
        bucket_id: BucketId, insurance_id: str, confirm: Confirm = False
    ) -> dict[str, Any]:
        _need_confirm(confirm, "deleting an insurance")
        await rt.run(
            insurances.delete_insurance, bucket_id=bucket_id, insurance_id=insurance_id
        )
        return {"deleted": True, "insurance_id": insurance_id}
