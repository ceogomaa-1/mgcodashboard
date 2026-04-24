-- Migration: add e-signature fields to onboarding_submissions
-- Run this in your Supabase SQL editor

ALTER TABLE public.onboarding_submissions
  ADD COLUMN IF NOT EXISTS signature_data_url  text,
  ADD COLUMN IF NOT EXISTS proposal_signed_at  timestamptz;
