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
	python3 scripts/sync_assets.py
	python3 scripts/sync_binary_assets.py
