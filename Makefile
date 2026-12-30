.PHONY: check test build run assets brand-assets

check:
	blood check --all-errors

test:
	blood test

build:
	mkdir -p target
	blood build hookd.docs.main -o target/hookd-docs --release --opt z --strip-blame

run:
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
	make test
	make build
