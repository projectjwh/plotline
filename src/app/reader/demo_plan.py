"""Assign sample access in the isolated local demo database only."""
import argparse

from src.app.main import create_demo


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("handle")
    parser.add_argument("plan", choices=["reader", "tasting", "full"])
    args = parser.parse_args()
    ctx = create_demo().state.ctx
    uid = ctx.identity.by_handle(args.handle)["id"]
    for plan in ("tasting", "full"):
        if plan == args.plan:
            ctx.entitlement.grant(uid, plan, "demo")
        else:
            ctx.entitlement.revoke(uid, plan)
    print(f"Local demo account {args.handle} now has {args.plan} access. Refresh the page.")


if __name__ == "__main__":
    main()
