import json
import unittest

from src.handlers.health import handler


class TestHealthHandler(unittest.TestCase):
    def test_health_returns_ok(self) -> None:
        response = handler({}, None)
        self.assertEqual(response["statusCode"], 200)
        self.assertEqual(response["headers"]["Content-Type"], "application/json")
        self.assertEqual(json.loads(response["body"]), {"status": "ok"})


if __name__ == "__main__":
    unittest.main()

