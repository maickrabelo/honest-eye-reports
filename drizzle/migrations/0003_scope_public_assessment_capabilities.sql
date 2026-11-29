CREATE OR REPLACE FUNCTION public.request_capability(header_name text) RETURNS text LANGUAGE sql STABLE SET search_path=public AS $$ SELECT NULLIF(COALESCE(NULLIF(current_setting('request.headers', true), ''), '{}')::jsonb ->> header_name, '') $$;
REVOKE ALL ON FUNCTION public.request_capability(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.request_capability(text) TO anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION public.can_manage_assessment_company(company uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path=public AS $$ SELECT auth.uid() IS NOT NULL AND (public.has_role(auth.uid(), 'admin') OR public.user_in_company(auth.uid(), company) OR EXISTS (SELECT 1 FROM public.company_sst_assignments c WHERE c.company_id=company AND public.user_in_sst_manager(auth.uid(),c.sst_manager_id))) $$;
REVOKE ALL ON FUNCTION public.can_manage_assessment_company(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.can_manage_assessment_company(uuid) TO anon, authenticated, service_role;
DO $$ DECLARE prefix text; pol record; BEGIN
FOREACH prefix IN ARRAY ARRAY['hseit','copsoq','burnout'] LOOP
 FOR pol IN SELECT policyname FROM pg_policies WHERE schemaname='public' AND tablename IN (prefix||'_responses',prefix||'_answers') AND (qual='true' OR with_check='true') LOOP
   IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=prefix||'_responses' AND policyname=pol.policyname) THEN EXECUTE format('DROP POLICY %I ON public.%I',pol.policyname,prefix||'_responses'); END IF;
   IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='public' AND tablename=prefix||'_answers' AND policyname=pol.policyname) THEN EXECUTE format('DROP POLICY %I ON public.%I',pol.policyname,prefix||'_answers'); END IF;
 END LOOP;
 EXECUTE format('CREATE POLICY "Capability read own response" ON public.%I FOR SELECT TO anon, authenticated USING (respondent_token = public.request_capability(''x-assessment-token'') AND length(respondent_token)>=32)',prefix||'_responses');
 EXECUTE format('CREATE POLICY "Scoped company response read" ON public.%I FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.%I a WHERE a.id=assessment_id AND public.can_manage_assessment_company(a.company_id)))',prefix||'_responses',prefix||'_assessments');
 EXECUTE format('CREATE POLICY "Capability submit active response" ON public.%I FOR INSERT TO anon, authenticated WITH CHECK (respondent_token=public.request_capability(''x-assessment-token'') AND length(respondent_token)>=32 AND EXISTS (SELECT 1 FROM public.%I a WHERE a.id=assessment_id AND a.is_active))',prefix||'_responses',prefix||'_assessments');
 EXECUTE format('CREATE POLICY "Scoped company answer read" ON public.%I FOR SELECT TO authenticated USING (EXISTS (SELECT 1 FROM public.%I r JOIN public.%I a ON a.id=r.assessment_id WHERE r.id=response_id AND public.can_manage_assessment_company(a.company_id)))',prefix||'_answers',prefix||'_responses',prefix||'_assessments');
 EXECUTE format('CREATE POLICY "Capability submit own answers" ON public.%I FOR INSERT TO anon, authenticated WITH CHECK (answer_value BETWEEN 1 AND 5 AND question_number BETWEEN 1 AND %s AND EXISTS (SELECT 1 FROM public.%I r JOIN public.%I a ON a.id=r.assessment_id WHERE r.id=response_id AND r.respondent_token=public.request_capability(''x-assessment-token'') AND length(r.respondent_token)>=32 AND a.is_active))',prefix||'_answers',CASE prefix WHEN 'hseit' THEN 35 WHEN 'copsoq' THEN 41 ELSE 20 END,prefix||'_responses',prefix||'_assessments');
END LOOP; END $$;
DROP POLICY "Public can view invitation by token" ON public.sector_viewer_invitations;
CREATE POLICY "Read exact pending invitation" ON public.sector_viewer_invitations FOR SELECT TO anon,authenticated USING (token=public.request_capability('x-invitation-token') AND status='pending' AND expires_at>now());
DROP POLICY "Manage cycles follows survey" ON public.pulse_survey_cycles;
CREATE POLICY "Manage cycles follows authorized survey" ON public.pulse_survey_cycles FOR ALL TO authenticated USING (EXISTS (SELECT 1 FROM public.pulse_surveys ps WHERE ps.id=pulse_survey_id AND public.can_manage_assessment_company(ps.company_id))) WITH CHECK (EXISTS (SELECT 1 FROM public.pulse_surveys ps WHERE ps.id=pulse_survey_id AND public.can_manage_assessment_company(ps.company_id)));
REVOKE EXECUTE ON FUNCTION public.restore_deleted_assessment(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.restore_deleted_assessment(uuid) TO service_role;