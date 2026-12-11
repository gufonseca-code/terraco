#!/usr/bin/env bash
# Provisions Google Cloud OIDC Workload Identity Federation (WIF) and a
# least-privilege service account for `.github/workflows/deploy-hosting-redirects.yml`.
#
# Usage:
#   ./infra/setup-hosting-wif.sh
#   ./infra/setup-hosting-wif.sh --set-gh-vars
#
# Optional environment overrides:
#   PROJECT_ID=terraco-a5ff7
#   GITHUB_REPO=gufonseca-code/terraco
#   POOL_ID=github-actions
#   PROVIDER_ID=github-oidc
#   SERVICE_ACCOUNT_ID=firebase-hosting-deployer
set -euo pipefail

SET_GH_VARS="false"
for arg in "$@"; do
  case "$arg" in
    --set-gh-vars)
      SET_GH_VARS="true"
      ;;
    *)
      echo "Unknown argument: $arg" >&2
      echo "Usage: $0 [--set-gh-vars]" >&2
      exit 1
      ;;
  esac
done

PROJECT_ID="${PROJECT_ID:-terraco-a5ff7}"
GITHUB_REPO="${GITHUB_REPO:-gufonseca-code/terraco}"
POOL_ID="${POOL_ID:-github-actions}"
PROVIDER_ID="${PROVIDER_ID:-github-oidc}"
SERVICE_ACCOUNT_ID="${SERVICE_ACCOUNT_ID:-firebase-hosting-deployer}"
SERVICE_ACCOUNT_EMAIL="${SERVICE_ACCOUNT_ID}@${PROJECT_ID}.iam.gserviceaccount.com"

PROJECT_NUMBER="$(gcloud projects describe "${PROJECT_ID}" --format="value(projectNumber)")"
WIF_PROVIDER_NAME="projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/providers/${PROVIDER_ID}"

echo "Enabling required Google Cloud APIs on ${PROJECT_ID}..."
gcloud services enable \
  iam.googleapis.com \
  iamcredentials.googleapis.com \
  sts.googleapis.com \
  firebasehosting.googleapis.com \
  --project="${PROJECT_ID}"

if ! gcloud iam workload-identity-pools describe "${POOL_ID}" \
  --project="${PROJECT_ID}" \
  --location="global" >/dev/null 2>&1; then
  echo "Creating Workload Identity Pool ${POOL_ID}..."
  gcloud iam workload-identity-pools create "${POOL_ID}" \
    --project="${PROJECT_ID}" \
    --location="global" \
    --display-name="GitHub Actions"
else
  echo "Workload Identity Pool ${POOL_ID} already exists."
fi

if ! gcloud iam workload-identity-pools providers describe "${PROVIDER_ID}" \
  --project="${PROJECT_ID}" \
  --location="global" \
  --workload-identity-pool="${POOL_ID}" >/dev/null 2>&1; then
  echo "Creating OIDC provider ${PROVIDER_ID} scoped to ${GITHUB_REPO}..."
  gcloud iam workload-identity-pools providers create-oidc "${PROVIDER_ID}" \
    --project="${PROJECT_ID}" \
    --location="global" \
    --workload-identity-pool="${POOL_ID}" \
    --display-name="GitHub OIDC" \
    --issuer-uri="https://token.actions.githubusercontent.com" \
    --attribute-mapping="google.subject=assertion.sub,attribute.actor=assertion.actor,attribute.repository=assertion.repository,attribute.ref=assertion.ref" \
    --attribute-condition="assertion.repository == '${GITHUB_REPO}'"
else
  echo "OIDC provider ${PROVIDER_ID} already exists."
fi

if ! gcloud iam service-accounts describe "${SERVICE_ACCOUNT_EMAIL}" \
  --project="${PROJECT_ID}" >/dev/null 2>&1; then
  echo "Creating least-privilege service account ${SERVICE_ACCOUNT_EMAIL}..."
  gcloud iam service-accounts create "${SERVICE_ACCOUNT_ID}" \
    --project="${PROJECT_ID}" \
    --display-name="GitHub Actions Firebase Hosting Redirect Deployer"
else
  echo "Service account ${SERVICE_ACCOUNT_EMAIL} already exists."
fi

echo "Granting roles/firebasehosting.admin on ${PROJECT_ID} to ${SERVICE_ACCOUNT_EMAIL}..."
gcloud projects add-iam-policy-binding "${PROJECT_ID}" \
  --member="serviceAccount:${SERVICE_ACCOUNT_EMAIL}" \
  --role="roles/firebasehosting.admin" \
  --condition=None >/dev/null

echo "Allowing GitHub repository ${GITHUB_REPO} to impersonate ${SERVICE_ACCOUNT_EMAIL} via WIF..."
gcloud iam service-accounts add-iam-policy-binding "${SERVICE_ACCOUNT_EMAIL}" \
  --project="${PROJECT_ID}" \
  --role="roles/iam.workloadIdentityUser" \
  --member="principalSet://iam.googleapis.com/projects/${PROJECT_NUMBER}/locations/global/workloadIdentityPools/${POOL_ID}/attribute.repository/${GITHUB_REPO}" >/dev/null

echo ""
echo "OIDC Workload Identity Federation is configured."
echo "  GCP_WORKLOAD_IDENTITY_PROVIDER=${WIF_PROVIDER_NAME}"
echo "  GCP_HOSTING_DEPLOY_SERVICE_ACCOUNT=${SERVICE_ACCOUNT_EMAIL}"

if [ "${SET_GH_VARS}" = "true" ]; then
  echo ""
  echo "Setting GitHub Actions repository variables on ${GITHUB_REPO}..."
  gh variable set GCP_WORKLOAD_IDENTITY_PROVIDER --repo "${GITHUB_REPO}" --body "${WIF_PROVIDER_NAME}"
  gh variable set GCP_HOSTING_DEPLOY_SERVICE_ACCOUNT --repo "${GITHUB_REPO}" --body "${SERVICE_ACCOUNT_EMAIL}"
  echo "GitHub repository variables updated. Trigger deploy via:"
  echo "  gh workflow run deploy-hosting-redirects.yml --repo ${GITHUB_REPO} --ref main"
else
  echo ""
  echo "Run the following commands to configure GitHub Actions variables and trigger the redirect deploy:"
  echo "  gh variable set GCP_WORKLOAD_IDENTITY_PROVIDER --repo ${GITHUB_REPO} --body \"${WIF_PROVIDER_NAME}\""
  echo "  gh variable set GCP_HOSTING_DEPLOY_SERVICE_ACCOUNT --repo ${GITHUB_REPO} --body \"${SERVICE_ACCOUNT_EMAIL}\""
  echo "  gh workflow run deploy-hosting-redirects.yml --repo ${GITHUB_REPO} --ref main"
fi
