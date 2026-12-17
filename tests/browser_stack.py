"""Exercise Next.js, FastAPI and disposable Postgres. Only auth and model responses are synthetic."""

from test_workspace import Workspace, ai, index
import os, sys, threading, json, shutil, subprocess, time
import uvicorn
from unittest.mock import patch


def provider(key, model, system, prompt, *args, **kwargs):
    if "findings" in prompt:
        return json.dumps(
            dict(
                findings=[
                    dict(
                        field="brief",
                        kind="faculty",
                        quote="local pricing",
                        message="Justify the comparison",
                        fix="local pricing with evidence",
                    )
                ]
            )
        )
    if "feedback_bank" in prompt:
        return json.dumps(
            dict(
                title="Pricing rubric",
                criteria=[
                    dict(
                        name="Evidence",
                        excellent="Concrete",
                        good="Relevant",
                        needs_work="Missing",
                        points="20",
                    )
                    for _ in range(4)
                ],
                feedback_bank="Point to evidence. " * 20,
                total="80",
            )
        )
    return json.dumps(
        dict(
            title="Pricing",
            brief="Compare local pricing. " * 20,
            checklist="Show evidence. " * 12,
            questions="PRIVATE NOTES " * 14,
        )
    )


if __name__ == "__main__":
    if not os.getenv("CW_TEST_DB"):
        sys.exit("Set CW_TEST_DB to a disposable local instance.")
    try:
        Workspace.setUpClass()
        Workspace.c.execute(
            """insert into cw.settings(data) values('{"paused":false,"quota":50,"globalQuota":50,"budget":100,"cost":1,"escalation":"test"}')"""
        )
        Workspace.auth.stop()
        from core import supabase

        def user(header):
            if header not in ("Bearer fixture-0", "Bearer fixture-2"):
                raise ValueError()
            return supabase.User(
                Workspace.users[int(header[-1])], "", "a.eyJhYWwiOiJhYWwyIn0.x"
            )

        with (
            patch.object(supabase, "verify_user", side_effect=user),
            patch.dict(ai.CALLERS, {"gemini": provider, "groq": provider}),
        ):
            server = uvicorn.Server(
                uvicorn.Config(
                    index.app, host="127.0.0.1", port=51988, log_level="warning"
                )
            )
            thread = threading.Thread(target=server.run, daemon=True)
            thread.start()
            for _ in range(100):
                if server.started:
                    break
                time.sleep(0.05)
            assert server.started
            try:
                code = subprocess.call(
                    [
                        shutil.which("npm"),
                        "--prefix",
                        "web",
                        "run",
                        "test:browser",
                        "--",
                        "--reporter=list",
                    ],
                    env={
                        **os.environ,
                        "CW_BROWSER_STACK": "1",
                        "API_DEV_URL": "http://127.0.0.1:51988",
                    },
                )
            finally:
                server.should_exit = True
                thread.join(10)
    finally:
        Workspace.doClassCleanups()
    sys.exit(code)
