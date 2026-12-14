# SmartCampus — Meta WhatsApp Business Cloud API Integration Setup Guide

This guide provides end-to-end instructions for configuring, testing, and deploying the official Meta WhatsApp Business Cloud API integration for the **SmartCampus Issue Reporting and Maintenance Management System**.

---

## Table of Contents
1. [Prerequisites & Meta Developer Account Setup](#1-prerequisites--meta-developer-account-setup)
2. [Enabling WhatsApp Cloud API on Meta App](#2-enabling-whatsapp-cloud-api-on-meta-app)
3. [Obtaining API Credentials & Permanent System User Token](#3-obtaining-api-credentials--permanent-system-user-token)
4. [Adding & Verifying Test Recipient Numbers (Sandbox Mode)](#4-adding--verifying-test-recipient-numbers-sandbox-mode)
5. [Configuring Environment Variables](#5-configuring-environment-variables)
6. [Sending Your First Real Test Message](#6-sending-your-first-real-test-message)
7. [Configuring Webhooks for Delivery & Read Receipts](#7-configuring-webhooks-for-delivery--read-receipts)
8. [Submitting WhatsApp Message Templates for Meta Approval](#8-submitting-whatsapp-message-templates-for-meta-approval)
9. [Migrating from Sandbox to Production](#9-migrating-from-sandbox-to-production)
10. [Troubleshooting & Meta Error Code Reference](#10-troubleshooting--meta-error-code-reference)

---

## 1. Prerequisites & Meta Developer Account Setup

To use the WhatsApp Business Cloud API, you need:
- A Facebook personal account to access the Meta Developer Portal.
- A **Meta Business Portfolio (Business Account)** registered at [business.facebook.com](https://business.facebook.com).
- Access to the [Meta for Developers Portal](https://developers.facebook.com).

### Step-by-Step Account Setup:
1. Navigate to [developers.facebook.com](https://developers.facebook.com) and log in.
2. Click **My Apps** in the upper-right corner.
3. Click **Create App**.
4. Select **Other** as the use case and click **Next**.
5. Select **Business** as the app type and click **Next**.
6. Enter an **App Name** (e.g., `SmartCampus-Notifications`).
7. Enter your **App Contact Email** and link your Meta **Business Account**.
8. Click **Create App** and complete the security verification.

---

## 2. Enabling WhatsApp Cloud API on Meta App

1. In your newly created app dashboard, locate the **Add products to your app** section.
2. Scroll to **WhatsApp** and click **Set up**.
3. Select your Meta Business Account (or create one if prompted) and click **Continue**.
4. Once loaded, click on **WhatsApp > API Setup** in the left-hand navigation sidebar.
5. Meta will automatically provide:
   - A free **Test Phone Number** (e.g., `+1 555-xxx-xxxx`).
   - A **Phone number ID** (e.g., `105938472910293`).
   - A **WhatsApp Business Account ID** (e.g., `104829104829104`).
   - A **Temporary Access Token** (valid for 24 hours).

---

## 3. Obtaining API Credentials & Permanent System User Token

> [!WARNING]
> The temporary access token shown in **API Setup** expires after 24 hours. For servers running 24/7, you **must generate a permanent System User Token**.

### How to Generate a Permanent Token:
1. Open [business.facebook.com/settings](https://business.facebook.com/settings) (Business Settings).
2. Under **Users** in the left sidebar, click **System Users**.
3. Click **Add**, enter the name `SmartCampus-Bot`, and choose role **Admin**.
4. Click **Create System User**.
5. Click **Assign Assets**:
   - Under **Apps**, select your SmartCampus app and grant **Full Control (Manage App)**.
   - Under **WhatsApp Accounts**, select your WhatsApp Business Account and grant **Full Control (Manage WhatsApp Account)**.
   - Click **Save Changes**.
6. Select the system user and click **Generate New Token**.
7. Select your SmartCampus app from the dropdown.
8. Under token permissions, check the following permissions:
   - `whatsapp_business_messaging`
   - `whatsapp_business_management`
9. Click **Generate Token**.
10. **Copy and immediately save the token**. This will not be shown again.

---

## 4. Adding & Verifying Test Recipient Numbers (Sandbox Mode)

In development sandbox mode, Meta allows sending messages only to up to 5 verified personal phone numbers.

1. In the Meta App Dashboard, go to **WhatsApp > API Setup**.
2. Look for Step 1: **Select phone numbers**.
3. In the **To** dropdown, select **Manage phone number list**.
4. Enter your phone number with the country code (e.g., for India: `+91 98765 43210`).
5. Meta will send a 6-digit verification code via WhatsApp or SMS.
6. Enter the verification code in Meta's dialog and submit.
7. The verified number is now authorized to receive test notifications.

---

## 5. Configuring Environment Variables

Open `server/.env` and update the WhatsApp section with your actual credentials:

```env
# =================================================================
# META WHATSAPP BUSINESS CLOUD API CONFIGURATION
# =================================================================
# Permanent System User Token from Meta Business Settings
WHATSAPP_ACCESS_TOKEN=EAAG...your_permanent_access_token_here...

# Found under WhatsApp > API Setup > Phone number ID
WHATSAPP_PHONE_NUMBER_ID=105938472910293

# Found under WhatsApp > API Setup > WhatsApp Business Account ID
WHATSAPP_BUSINESS_ACCOUNT_ID=104829104829104

# A secure random secret string you choose for webhook subscription verification
WHATSAPP_VERIFY_TOKEN=smartcampus_meta_webhook_secret_2026_xyz

# Meta App Secret (Found in Meta Dashboard > App Settings > Basic > App Secret)
WHATSAPP_APP_SECRET=a1b2c3d4e5f67890abcdef1234567890

# Meta Graph API Version (defaults to v21.0)
WHATSAPP_API_VERSION=v21.0

# Optional fallback administrator phone number (E.164 format)
CAMPUS_ADMIN_WHATSAPP=+919876543210
```

> [!NOTE]
> If `WHATSAPP_ACCESS_TOKEN` or `WHATSAPP_PHONE_NUMBER_ID` is left empty or set to placeholder strings, the system will record an audit entry with status `UNCONFIGURED_CREDENTIALS` and will never throw runtime errors or interrupt regular complaint workflows.

---

## 6. Sending Your First Real Test Message

Once you have saved your credentials in `server/.env`:

1. Restart the backend server:
   ```bash
   cd server
   npm run dev
   ```
2. Log into the SmartCampus application as an **Administrator**.
3. In the sidebar, navigate to the **WhatsApp Alerts** tab.
4. Check the **Cloud API Status** banner at the top — it will show `Active (Configured)` with your Phone Number ID and API version.
5. In the **Send Manual Test Dispatch** box:
   - Enter your verified test recipient phone number (e.g., `+919876543210`).
   - Select a template (e.g., `Complaint Progress Update`).
   - Select a sample ticket priority and category.
   - Click **Send Test Notification**.
6. The audit log below will instantly update with the newly generated `wamid....` message ID and `SENT` status, and your phone will receive the live WhatsApp message.

---

## 7. Configuring Webhooks for Delivery & Read Receipts

To receive real-time updates when messages are delivered, read, or failed:

### A. Exposing Your Local Server (Development Only)
Meta Cloud API requires a publicly accessible HTTPS endpoint. In development, use a secure tunnel such as `ngrok` or `localtunnel`:

```bash
# Example using ngrok on backend port 5000
ngrok http 5000
```
Copy the generated forwarding HTTPS URL (e.g., `https://abc1234.ngrok-free.app`).

### B. Setting Up Webhook in Meta App Dashboard
1. Go to **WhatsApp > Configuration** in your Meta App Dashboard.
2. In the **Webhook** section, click **Edit**.
3. In **Callback URL**, enter:
   ```
   https://abc1234.ngrok-free.app/api/v1/whatsapp/webhook
   ```
4. In **Verify Token**, enter the exact string configured in your `WHATSAPP_VERIFY_TOKEN` (e.g., `smartcampus_meta_webhook_secret_2026_xyz`).
5. Click **Verify and Save**.
6. Under **Webhook fields**, click **Manage** and subscribe to:
   - `messages` (delivers message statuses: `sent`, `delivered`, `read`, `failed`).

---

## 8. Submitting WhatsApp Message Templates for Meta Approval

Business-initiated conversations outside a 24-hour customer care window require Meta-approved templates. Submit these 6 templates in **Meta Business Manager > WhatsApp Manager > Message Templates**.

| # | Template Name | Category | Language | Content Specification |
|---|---|---|---|---|
| 1 | `smartcampus_complaint_submitted` | UTILITY | `en_US` | **Header:** None<br>**Body:** `Hello {{1}}, your complaint #{{2}} regarding {{3}} ({{4}} Priority) has been registered. Expected resolution time: {{5}} hours. Track live status on SmartCampus portal.` |
| 2 | `smartcampus_tech_assigned` | UTILITY | `en_US` | **Header:** None<br>**Body:** `Hello {{1}}, maintenance ticket #{{2}} ({{3}}, {{4}} Priority) located at {{5}} has been assigned to you. Reporter: {{6}}. Please review on your dashboard.` |
| 3 | `smartcampus_status_progress` | UTILITY | `en_US` | **Header:** None<br>**Body:** `Hello {{1}}, work has begun on your ticket #{{2}} ({{3}}). Assigned technician: {{4}}. We will notify you once maintenance is complete.` |
| 4 | `smartcampus_status_completed` | UTILITY | `en_US` | **Header:** None<br>**Body:** `Hello {{1}}, ticket #{{2}} ({{3}}) has been marked COMPLETED. Resolution remarks: "{{4}}". Please visit the portal to verify and submit feedback.` |
| 5 | `smartcampus_status_closed` | UTILITY | `en_US` | **Header:** None<br>**Body:** `Hello {{1}}, maintenance ticket #{{2}} ({{3}}) has been formally CLOSED following resolution verification. Thank you for keeping our campus safe.` |
| 6 | `smartcampus_urgent_alert` | UTILITY | `en_US` | **Header:** None<br>**Body:** `URGENT ALERT: High-priority complaint #{{1}} ({{2}}) reported at {{3}} on {{4}}. Details: "{{5}}". Immediate administrative action required.` |

> [!TIP]
> Meta utility templates for transactional operations (status updates, ticket notifications) are usually auto-approved within 2 to 5 minutes.

---

## 9. Migrating from Sandbox to Production

When moving from development to a campus-wide production rollout:
1. **Register a Real Phone Number:**
   - Purchase or assign a dedicated SIM/phone number for the campus notification bot.
   - The number must not currently be registered with any standard WhatsApp account.
   - Go to **WhatsApp > API Setup > Add Phone Number** in the Meta Developer portal.
   - Verify the number via SMS OTP or phone call.
2. **Complete Meta Business Verification:**
   - Go to [business.facebook.com/settings/info](https://business.facebook.com/settings/info).
   - Upload campus registration documents (official certificate of incorporation / government university decree).
   - This increases messaging limits from 250 numbers/day to 1,000, 10,000, or unlimited numbers/day.
3. **Deploy Backend with HTTPS:**
   - Deploy backend to your cloud server (e.g., AWS, Render, DigitalOcean, or university on-premise server) with a valid SSL/TLS certificate.
   - Update Webhook Callback URL in Meta Dashboard to `https://your-domain.edu/api/v1/whatsapp/webhook`.
4. **Update Production Environment Variables:**
   - Replace sandbox Phone Number ID with the production Phone Number ID.
   - Ensure the permanent System User Token is securely loaded in production secret storage.

---

## 10. Troubleshooting & Meta Error Code Reference

| Meta Error Code | Description | Root Cause & Resolution |
|---|---|---|
| **190** | `Invalid OAuth access token` | The access token has expired (using temporary token) or was revoked. Generate a permanent System User Token as described in Section 3. |
| **100** | `Invalid parameter / Phone number not valid` | The phone number is malformed. Ensure phone number is in E.164 format without extra spaces or special characters (e.g., `+919876543210`). |
| **131030** | `Recipient not in allowed list` | App is still in **Sandbox / Development Mode** and the recipient phone number has not been added to the verified test recipients list. See Section 4. |
| **132000** | `Template does not exist` | The template name or language code in Meta Graph API payload does not match the approved template in WhatsApp Manager. Verify template names. |
| **132001** | `Template parameter count mismatch` | The number of parameters sent in the body does not match `{{1}}, {{2}}...` placeholders in Meta's approved template. |
| **131026** | `Message undeliverable` | Recipient number does not have an active WhatsApp account or recipient has blocked the sender business number. |
| **131047** | `Re-engagement message window expired` | More than 24 hours have elapsed since the user last messaged the business. Use an approved **template message** instead of a freeform text message. |
