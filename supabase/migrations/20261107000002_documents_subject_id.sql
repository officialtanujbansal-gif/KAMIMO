-- Migration: Add subject_id to documents table
-- Enables linking uploaded documents directly to study subjects with ON DELETE SET NULL

ALTER TABLE public.documents
ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;

CREATE INDEX IF NOT EXISTS idx_documents_subject_id ON public.documents(subject_id);
