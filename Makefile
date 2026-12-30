.PHONY: check test build run assets

check:
	blood check --all-errors

test:
	blood test

build:
	mkdir -p target
	blood build hookd.docs.main -o target/hookd-docs --release --opt z --strip-blame

run:
	blood run

assets:
	bun run css
	python3 scripts/sync_assets.py
	python3 scripts/sync_binary_assets.py

ci:
	make assets
	make check
	make test
	make build
