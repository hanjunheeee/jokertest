#!/usr/bin/env bash
# CI 백엔드 파일, npm ci → eslint (가벼운 판: 시험 폴더가 없어 시험 단계 뺌)
# GitHub Actions ci.yml·GitLab gitlab-ci.yml의 backend 일이 부름, 로컬: CI_SKIP_INSTALL=1 bash deploy/ci/scripts/backend.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/common.sh"

npm_ci backend
npm_run backend lint
