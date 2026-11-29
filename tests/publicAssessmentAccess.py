"""Run with app URL/key in env and TEST_HSEIT_ASSESSMENT (demo only)."""
import os
import uuid
import requests

base = os.environ['VITE_SUPABASE_URL'] + '/rest/v1/'
key = os.environ['VITE_SUPABASE_PUBLISHABLE_KEY']
headers = {'apikey': key, 'Authorization': 'Bearer ' + key}
for table in ['hseit_responses', 'copsoq_responses', 'burnout_responses',
              'hseit_answers', 'copsoq_answers', 'burnout_answers', 'sector_viewer_invitations']:
    r = requests.get(base + table, headers=headers, params={'select': 'id', 'limit': 1}, timeout=30)
    assert (r.status_code == 200 and r.json() == []) or r.status_code in (401, 403), table

token = str(uuid.uuid4())
response_id = str(uuid.uuid4())
payload = {'id': response_id, 'assessment_id': os.environ['TEST_HSEIT_ASSESSMENT'],
           'respondent_token': token, 'demographics': {'test': 'security-regression'}}
r = requests.post(base + 'hseit_responses', headers=headers, json=payload, timeout=30)
assert r.status_code in (401, 403), 'A response without its capability must fail'
own = {**headers, 'x-assessment-token': token, 'Prefer': 'return=representation'}
r = requests.post(base + 'hseit_responses', headers=own, json=payload, timeout=30)
assert r.status_code == 201, r.text
assert r.json()[0]['id'] == response_id
answer = {'response_id': response_id, 'question_number': 1, 'answer_value': 3}
r = requests.post(base + 'hseit_answers', headers=headers, json=answer, timeout=30)
assert r.status_code in (401, 403)
r = requests.post(base + 'hseit_answers', headers={**headers, 'x-assessment-token': token}, json=answer, timeout=30)
assert r.status_code == 201, r.text
r = requests.get(base + 'hseit_responses', headers=headers, params={'id': 'eq.'+response_id, 'select': 'id'}, timeout=30)
assert r.json() == []
print('Public bulk reads blocked; own response accepted; foreign answer rejected.')
print('Cleanup exact demo response:', response_id)