import json
import urllib.request
import urllib.error

from test_marketplace import MarketplaceTests


class RemainingFeatureTests(MarketplaceTests):
    def test_customer_cart_sync_coupon_and_optional_mfa(self):
        cart = self.request(
            "/api/customer/cart",
            {"items": [{"id": 1, "variant_id": 11, "quantity": 2}]},
        )
        self.assertEqual(cart["items"][0]["quantity"], 2)
        synced = self.request("/api/customer/cart")
        self.assertEqual(synced["items"][0]["variant_id"], 11)

        coupon = self.request(
            "/api/coupons/create",
            {
                "code": "SAVE100",
                "description": "Synthetic fixed discount",
                "discount_type": "fixed",
                "discount_value": 1000,
                "min_subtotal_paisa": 5000,
                "max_uses": 10,
                "per_customer_limit": 1,
            },
            user=3,
        )
        self.assertEqual(coupon["code"], "SAVE100")

        quote = self.request(
            "/api/cart/quote",
            {
                "items": [{"id": 1, "variant_id": 11, "quantity": 2}],
                "delivery_zone": "dhaka",
                "coupon_code": "SAVE100",
            },
        )
        self.assertEqual(quote["discount_paisa"], 1000)
        self.assertEqual(quote["coupon_code"], "SAVE100")

        order = self.request(
            "/api/orders/place",
            {
                "items": [{"id": 1, "variant_id": 11, "quantity": 2}],
                "customer_name": "Test buyer",
                "phone": "01700000000",
                "delivery_address": "Test street, Dhaka",
                "delivery_zone": "dhaka",
                "payment_method": "cod",
                "delivery_confirmed": True,
                "request_key": "coupon-request-key-0001",
                "coupon_code": "SAVE100",
            },
            status=201,
        )
        self.assertEqual(order["discount_paisa"], 1000)

    def test_optional_customer_mfa_setup_enable_and_signin(self):
        setup = self.request(
            "/api/account/mfa",
            {"action": "setup", "password": "test-password-12345"},
        )
        secret = setup["secret"]
        code = _totp(secret)
        enabled = self.request(
            "/api/account/mfa",
            {
                "action": "enable",
                "password": "test-password-12345",
                "code": code,
            },
        )
        self.assertTrue(enabled["recovery_codes"])

        req = urllib.request.Request(
            self.base + "/api/signin",
            data=json.dumps(
                {
                    "email": "1@example.test",
                    "password": "test-password-12345",
                    "otp": _totp(secret, 30),
                }
            ).encode(),
            headers={
                "Origin": self.base,
                "Content-Type": "application/json",
            },
        )
        with urllib.request.urlopen(req) as response:
            self.assertEqual(response.status, 200)


def _totp(secret, offset_seconds=0):
    import base64
    import hashlib
    import hmac
    import struct
    import time

    key = base64.b32decode(secret)
    step = (int(time.time()) + offset_seconds) // 30
    raw = hmac.new(key, struct.pack(">Q", step), hashlib.sha1).digest()
    offset = raw[-1] & 15
    code = (
        struct.unpack(">I", raw[offset : offset + 4])[0] & 0x7FFFFFFF
    ) % 1000000
    return str(code).zfill(6)
