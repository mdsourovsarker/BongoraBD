"""Read-only client for the marketplace's public, verified product catalog."""

import json
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen


class CatalogUnavailable(RuntimeError):
    """Raised when the marketplace catalog cannot provide verified facts."""


class MarketplaceCatalog:
    def __init__(self, base_url: str, timeout_seconds: float = 3.0):
        self.base_url = base_url.rstrip("/")
        self.timeout_seconds = timeout_seconds

    def _get_json(self, url: str) -> object:
        request = Request(
            url,
            headers={"Accept": "application/json", "User-Agent": "BongoraBDChatbot/1.0"},
        )
        try:
            with urlopen(request, timeout=self.timeout_seconds) as response:
                body = response.read(1_000_001)
        except (HTTPError, URLError, TimeoutError, OSError) as error:
            raise CatalogUnavailable("Marketplace information request failed") from error
        if len(body) > 1_000_000:
            raise CatalogUnavailable("Marketplace response was too large")
        try:
            return json.loads(body)
        except (UnicodeDecodeError, json.JSONDecodeError) as error:
            raise CatalogUnavailable("Marketplace response was invalid") from error

    def _catalog_response(self, url: str) -> dict[str, list[dict]]:
        payload = self._get_json(url)
        if (
            not isinstance(payload, dict)
            or not isinstance(payload.get("products"), list)
            or not isinstance(payload.get("alternatives", []), list)
        ):
            raise CatalogUnavailable("Marketplace catalog response had an invalid shape")
        return {
            "products": payload["products"][:4],
            "alternatives": payload.get("alternatives", [])[:3],
        }

    def search(self, query: str, product_id: int | None = None) -> dict[str, list[dict]]:
        parameters = {"limit": 4}
        if product_id is not None:
            parameters["product_id"] = product_id
        else:
            parameters["q"] = query[:100]
        return self._catalog_response(
            f"{self.base_url}/api/chatbot/catalog?{urlencode(parameters)}"
        )

    def browse(self) -> dict[str, list[dict]]:
        parameters = urlencode({"limit": 4, "browse": "true"})
        return self._catalog_response(
            f"{self.base_url}/api/chatbot/catalog?{parameters}"
        )

    def business_info(self) -> dict[str, str]:
        payload = self._get_json(f"{self.base_url}/api/chatbot/business-info")
        if (
            not isinstance(payload, dict)
            or not isinstance(payload.get("owner"), str)
            or not payload["owner"].strip()
            or len(payload["owner"]) > 160
        ):
            raise CatalogUnavailable("Verified marketplace business information was invalid")
        return {"owner": payload["owner"].strip()}
