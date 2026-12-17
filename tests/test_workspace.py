import unittest, os, sys, uuid, base64, json
from pathlib import Path
from unittest.mock import patch
import psycopg
from fastapi.testclient import TestClient

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "api"))
import index
from core import supabase, checks, ai


class Scoring(unittest.TestCase):
    def test_exact(self):
        r = dict(
            criteria=[
                dict(name="a", excellent="x", good="y", needs_work="z", points="20")
            ]
            * 4,
            target="100",
            passing="50",
        )
        self.assertEqual(checks.score(r), ["80 of 100 allocated. Add 20 points."])
        self.assertFalse(checks.score(dict(r, mode="passfail")))
        self.assertTrue(checks.score(dict(r, target=80, bands="A,0,50\nB,49,80")))
        self.assertFalse(checks.score(dict(r, target="80.0", bands="A,0,50\nB,50,80")))


@unittest.skipUnless(os.getenv("CW_TEST_DB"), "Requires local temporary PostgreSQL")
class Workspace(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        url = os.environ["CW_TEST_DB"]
        assert "@127.0.0.1:" in url
        cls.root = psycopg.connect(url, autocommit=True)
        cls.name = "cwtest" + uuid.uuid4().hex
        cls.root.execute("create database " + cls.name)
        cls.addClassCleanup(cls.cleanup)
        cls.env = patch.dict(
            os.environ,
            {
                "CW_DATABASE_URL": url.rsplit("/", 1)[0] + "/" + cls.name,
                "GEMINI_API_KEY": "mock",
                "GEMINI_MODELS": "test",
                "PROVIDER_ORDER": "gemini",
            },
        )
        cls.env.start()
        cls.c = psycopg.connect(os.environ["CW_DATABASE_URL"], autocommit=True)
        run = cls.c.execute
        for role in ("anon", "authenticated"):
            if not run("select 1 from pg_roles where rolname=%s", (role,)).fetchone():
                run("create role " + role)
        run(
            "create schema auth;create function auth.uid() returns uuid language sql as $$select null::uuid$$;create table auth.users(id uuid primary key,email text,banned_until timestamptz)"
        )
        run(
            Path("supabase/schema.sql")
            .read_text()
            .replace("create extension if not exists pgcrypto;", "")
        )
        cls.users = [str(uuid.uuid4()) for _ in range(4)]
        for i, x in enumerate(cls.users):
            run(
                "insert into auth.users(id,email) values(%s,%s)",
                (x, f"test{i}@example.invalid"),
            )
        for t in ["assignment", "rubric", "policy", "prep"]:
            run(
                "insert into public.materials(user_id,course_name,title,tool,sections) values(%s,'Legacy','Example',%s,%s)",
                (
                    cls.users[0],
                    t,
                    json.dumps(
                        [dict(id="brief", kind="text", title="Brief", content="old")]
                    ),
                ),
            )
        before = run("select * from public.materials order by id").fetchall()
        # Snapshot and restore the legacy database using PostgreSQL database templates.
        cls.c.close()
        backup = cls.name + "_snapshot"
        restored = cls.name + "_restore"
        cls.root.execute("create database " + backup + " template " + cls.name)
        try:
            cls.root.execute("create database " + restored + " template " + backup)
            try:
                with psycopg.connect(url.rsplit("/", 1)[0] + "/" + restored) as check:
                    assert (
                        check.execute(
                            "select * from public.materials order by id"
                        ).fetchall()
                        == before
                    )
            finally:
                cls.root.execute("drop database " + restored)
        finally:
            cls.root.execute("drop database " + backup)
        cls.c = psycopg.connect(os.environ["CW_DATABASE_URL"], autocommit=True)
        run = cls.c.execute
        for _ in range(2):
            run(Path("supabase/v11.sql").read_text())
        assert before == run("select * from public.materials order by id").fetchall()
        assert (
            run("select count(*) from cw.items where course is null").fetchone()[0] == 4
        )
        run(
            "update cw.accounts set role='admin' where id in (%s,%s)",
            tuple(cls.users[2:]),
        )
        cls.auth = patch.object(
            supabase,
            "verify_user",
            side_effect=lambda a: supabase.User(
                cls.users[int(a)],
                "",
                "a." + base64.urlsafe_b64encode(b'{"aal":"aal2"}').decode() + ".x",
            ),
        )
        cls.auth.start()

    @classmethod
    def cleanup(cls):
        if hasattr(cls, "auth"):
            cls.auth.stop()
        if hasattr(cls, "c"):
            cls.c.close()
        cls.env.stop()
        cls.root.execute("drop database " + cls.name)
        cls.root.close()

    def setUp(self):
        self.client = TestClient(index.app, headers={"Authorization": "0"})
        self.addCleanup(self.client.close)

    def test_flow(self):
        c = self.client
        self.assertEqual(c.get("/api/admin").status_code, 403)
        self.assertEqual(
            c.get("/api/materials", headers={"Authorization": "2"}).status_code, 403
        )
        cr = c.post("/api/courses", json={"data": dict(name="BUS", term="Fall")}).json()
        data = dict(
            title="Essay",
            tool="assignment",
            sections=[dict(id="brief", kind="text", title="Brief", content="Explain")],
        )
        res = c.post("/api/materials", json=dict(data=data, course=cr["id"]))
        self.assertEqual(res.status_code, 200, res.text)
        path = "/api/materials/" + res.json()["id"]
        self.assertEqual(c.get(path, headers={"Authorization": "1"}).status_code, 404)
        rv = c.post(path + "/review", json=dict(rev=1)).json()
        self.assertEqual(
            c.post(
                path + "/decision",
                json=dict(rev=1, review=rv["id"], decisions={}, ack=True, approve=True),
            ).status_code,
            200,
        )
        self.assertEqual(c.patch(path, json=dict(rev=1, data=data)).status_code, 200)
        self.assertEqual(c.patch(path, json=dict(rev=1, data=data)).status_code, 409)
        self.assertTrue(c.get(path + "/history").json()[-1]["approved"])
        self.assertTrue(c.get(path).json()["review"]["stale"])
        self.assertEqual(
            c.delete("/api/courses/" + cr["id"] + "?rev=1").status_code, 200
        )
        self.assertTrue(c.get("/api/me/export").json()["items"])

    def test_registration(self):
        with self.assertRaises(psycopg.Error):
            self.c.execute(
                "insert into auth.users values(gen_random_uuid(),'new@example.invalid')"
            )
        self.client.post(
            "/api/admin/invite",
            json={"email": "new@example.invalid"},
            headers={"Authorization": "2"},
        ).raise_for_status()
        self.c.execute(
            "insert into auth.users values(gen_random_uuid(),'new@example.invalid')"
        )
        self.assertFalse(
            self.c.execute(
                "select has_table_privilege('authenticated','public.materials','select')"
            ).fetchone()[0]
        )

    def test_reservations(self):
        from concurrent.futures import ThreadPoolExecutor

        c = self.client
        admin = {"Authorization": "2"}
        cfg = c.get("/api/admin", headers=admin).json()["settings"]
        version = cfg.pop("version")
        cfg.update(
            paused=False, quota=1, globalQuota=1, budget=1, cost=1, escalation="Support"
        )
        r = c.post(
            "/api/admin/settings", headers=admin, json={"data": cfg, "version": version}
        )
        self.assertEqual(r.status_code, 200, r.text)
        b = dict(tool="rewrite", inputs=dict(section="example"))
        with patch.dict(ai.CALLERS, {"gemini": lambda *a, **kw: '{"text":"Try this"}'}):
            with ThreadPoolExecutor(2) as pool:
                results = list(
                    pool.map(lambda _: c.post("/api/generate", json=b), range(2))
                )
            self.assertEqual(
                sorted(r.status_code for r in results),
                [200, 429],
                [r.text for r in results],
            )
            self.assertEqual(c.get("/api/usage").json()["used"], 1)
            rid = str(uuid.uuid4())
            c.post("/api/cancel/" + rid).raise_for_status()
            self.assertEqual(
                c.post("/api/generate", json=dict(b, request_id=rid)).status_code, 409
            )
            self.assertEqual(
                c.post(
                    "/api/generate",
                    json=dict(
                        tool="feedback",
                        inputs=dict(student_draft="private"),
                        draft_privacy_acknowledged=True,
                        version=version + 1,
                    ),
                ).status_code,
                403,
            )

    def test_mfa_and_rotation(self):
        from cryptography.fernet import Fernet

        low = supabase.User(self.users[2], "", "a.eyJhYWwiOiJhYWwxIn0.x")
        with patch.object(supabase, "verify_user", return_value=low):
            self.assertEqual(self.client.get("/api/admin").status_code, 403)
            self.assertFalse(self.client.get("/api/me").json()["verified"])
        admin = {"Authorization": "2"}
        get = lambda: self.client.get("/api/admin", headers=admin)
        key = "test-private-secret"
        with (
            patch.dict(os.environ, {"CW_KEY_SECRET": Fernet.generate_key().decode()}),
            patch.dict(ai.CALLERS, {"gemini": lambda *a, **kw: '{"ok":true}'}),
        ):

            def action(which):
                version = get().json()["settings"]["version"]
                return self.client.post(
                    "/api/admin/" + which,
                    headers=admin,
                    json=dict(provider="gemini", key=key, version=version),
                )

            action("rotate").raise_for_status()
            self.assertNotIn(key, get().text)
            self.assertEqual(get().json()["credentials"][0]["suffix"], key[-4:])
            self.assertNotIn(
                key,
                self.c.execute("select encrypted from cw.credentials").fetchone()[0],
            )
            action("disable").raise_for_status()
            self.assertFalse(get().json()["credentials"][0]["enabled"])
            self.c.execute("delete from cw.credentials")

    def test_term_and_stale(self):
        c = self.client
        course = c.post(
            "/api/courses", json=dict(data=dict(name="Math", term="Spring"))
        ).json()
        item = c.post(
            "/api/materials",
            json=dict(
                course=course["id"],
                data=dict(
                    tool="assignment",
                    title="Assess",
                    sections=[
                        dict(id="brief", title="Task", kind="text", content="Task"),
                        dict(id="feedback_bank", kind="text", content="Private"),
                    ],
                ),
            ),
        ).json()
        path = "/api/materials/" + item["id"]
        rv = c.post(path + "/review", json=dict(rev=1)).json()
        course["data"]["outcomes"] = "Analyze"
        c.post("/api/courses", json=course).raise_for_status()
        self.assertTrue(c.get(path).json()["review"]["stale"])
        self.assertEqual(
            c.post(
                path + "/decision",
                json=dict(rev=1, review=rv["id"], approve=True, ack=True, decisions={}),
            ).status_code,
            409,
        )
        copy = c.post(
            "/api/courses",
            json=dict(
                data=dict(name="Science", term="Fall"),
                templates=[dict(id=item["id"], rev=1)],
            ),
        )
        copy.raise_for_status()
        copied = c.get("/api/materials?q=Science").json()["materials"]
        self.assertEqual(len(copied), 1)
        self.assertNotIn("Private", c.get("/api/materials/" + copied[0]["id"]).text)

    def test_recovery_and_suspension(self):
        # Simulate recovery with a second verified operator. Supabase owns actual TOTP reset.
        op = {"Authorization": "3"}
        for active in (False, True):
            self.client.post(
                "/api/admin/access",
                headers=op,
                json=dict(id=self.users[2], role="admin", active=active),
            ).raise_for_status()
            reply = self.client.get("/api/admin", headers={"Authorization": "2"})
            self.assertEqual(reply.status_code, 200 if active else 403)
        for active in (False, True):
            self.client.post(
                "/api/admin/access",
                headers=op,
                json=dict(id=self.users[0], role="professor", active=active),
            ).raise_for_status()
            self.assertEqual(
                self.client.get("/api/materials").status_code, 200 if active else 403
            )

    def test_unapproved_fallback(self):
        from unittest.mock import Mock
        from core.control import validate
        from core.db import defaults
        from core.errors import FriendlyError

        cfg = defaults()
        cfg.update(
            paused=False,
            quota=100,
            globalQuota=100,
            budget=100,
            cost=0.1,
            escalation="test",
            drafts=True,
            draftProviders=["gemini"],
            types="synthetic",
            support="test",
            backup="one day",
            retention="one day",
            deletion="one day",
        )
        cfg["routes"]["feedback"] = ["gemini", "groq"]
        with self.assertRaises(FriendlyError):
            validate(cfg)
        cfg["routes"]["feedback"] = ["gemini"]
        validate(cfg)
        admin = {"Authorization": "2"}
        version = self.client.get("/api/admin", headers=admin).json()["settings"][
            "version"
        ]
        self.client.post(
            "/api/admin/settings", headers=admin, json=dict(data=cfg, version=version)
        ).raise_for_status()
        fallback = Mock()
        with (
            patch.dict(os.environ, {"GROQ_API_KEY": "mock"}),
            patch.dict(
                ai.CALLERS,
                {
                    "gemini": Mock(side_effect=ai.ProviderError("timeout")),
                    "groq": fallback,
                },
            ),
        ):
            r = self.client.post(
                "/api/generate",
                json=dict(
                    tool="feedback",
                    inputs=dict(student_draft="Synthetic essay"),
                    draft_privacy_acknowledged=True,
                    version=version + 1,
                ),
            )
            self.assertEqual(r.status_code, 503, r.text)
            fallback.assert_not_called()
            report = self.client.get("/api/admin", headers=admin)
            self.assertGreaterEqual(report.json()["stats"]["uncertain"], 1)
            self.assertNotIn("Synthetic essay", report.text)

    def test_z_last_admin(self):
        from concurrent.futures import ThreadPoolExecutor

        def disable(i):
            return self.client.post(
                "/api/admin/access",
                headers={"Authorization": str(i)},
                json=dict(id=self.users[i], role="admin", active=False),
            ).status_code

        with ThreadPoolExecutor(2) as pool:
            results = list(pool.map(disable, [2, 3]))
        self.assertEqual(results.count(200), 1)
        self.assertEqual(
            self.c.execute(
                "select count(*) from cw.accounts where active and role='admin'"
            ).fetchone()[0],
            1,
        )
