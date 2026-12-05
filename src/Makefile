.PHONY: install dev build start test typecheck demo bench redteam verify run docker docker-ui

install:
	npm ci

dev:
	npm run dev

build:
	npm run build

start:
	npm start

test:
	npm test

typecheck:
	npm run typecheck

demo:
	npm run demo

bench:
	npm run bench -- --count 100000

redteam:
	npm run redteam

verify:
	npm run typecheck && npm test && npm run build

run: demo

docker:
	docker build -t pramaan-2.0 .

docker-ui: docker
	docker run --rm -p 3000:3000 pramaan-2.0 npm start
