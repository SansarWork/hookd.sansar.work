.PHONY: version check lint test build run assets brand-assets ci

version:
	python3 scripts/sync_version.py

check: version
	blood check --all-errors

lint: version
	blood lint

test: version
	blood test

build: version
	mkdir -p target
	blood build hookd.docs.main -o target/hookd-docs --release --opt z --strip-blame

run: version
	blood run

brand-assets:
	python3 scripts/render_brand_assets.py

assets:
	bun run diagrams
	bun run css
	python3 scripts/sync_assets.py
	python3 scripts/sync_binary_assets.py

ci:
	make assets
	make check
	make lint
	make test
	make build
