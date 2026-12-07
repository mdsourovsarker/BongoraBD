from backend import config


def test_shared_ai_api_key_and_generic_brand_are_loaded(monkeypatch):
    monkeypatch.setenv("AI_PROVIDER", "gemini")
    monkeypatch.setenv("AI_API_KEY", "test-provider-key")
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    monkeypatch.setenv("BRAND_NAME", "Example Store")
    monkeypatch.setenv("ALLOWED_ORIGINS", "https://shop.example, https://admin.example/")
    monkeypatch.delenv("CORS_ALLOWED_ORIGINS", raising=False)

    settings = config._load_settings()

    assert settings.gemini_api_key == "test-provider-key"
    assert settings.brand_name == "Example Store"
    assert settings.cors_allowed_origins == (
        "https://shop.example",
        "https://admin.example",
        "http://127.0.0.1:5500",
    )


def test_legacy_cors_setting_remains_supported(monkeypatch):
    monkeypatch.delenv("ALLOWED_ORIGINS", raising=False)
    monkeypatch.setenv("CORS_ALLOWED_ORIGINS", "https://legacy.example")

    assert config._read_origins() == (
        "https://legacy.example",
        "http://127.0.0.1:5500",
    )


def test_marketplace_origin_is_allowed_for_browser_requests(monkeypatch):
    monkeypatch.setenv("ALLOWED_ORIGINS", "http://localhost:4173")
    monkeypatch.setenv("MARKETPLACE_API_URL", "https://shop.example.com")

    assert config._read_origins() == (
        "http://localhost:4173",
        "https://shop.example.com",
    )


def test_marketplace_api_origin_is_validated(monkeypatch):
    monkeypatch.setenv("MARKETPLACE_API_URL", "https://shop.example.com/")
    assert config._read_marketplace_api_url() == "https://shop.example.com"

    monkeypatch.setenv("MARKETPLACE_API_URL", "http://127.0.0.1:5500")
    assert config._read_marketplace_api_url() == "http://127.0.0.1:5500"


def test_marketplace_api_rejects_non_https_and_paths(monkeypatch):
    monkeypatch.setenv("MARKETPLACE_API_URL", "http://shop.example.com")
    try:
        config._read_marketplace_api_url()
    except ValueError as error:
        assert "HTTPS" in str(error)
    else:
        raise AssertionError("Non-loopback HTTP marketplace URLs must be rejected")

    monkeypatch.setenv("MARKETPLACE_API_URL", "https://shop.example.com/private")
    try:
        config._read_marketplace_api_url()
    except ValueError as error:
        assert "origin" in str(error)
    else:
        raise AssertionError("Marketplace paths must be rejected")
