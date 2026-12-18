import json
import os

WS = r'C:\Users\11148\Documents\deepseek-harness\default-workspace'
EV = os.path.join(WS, 'tools', '_review', 'page-evidence-20261215')
files = [
    os.path.join(EV, 'run-results.json'),
    os.path.join(EV, 'write', 'write-results.json'),
    os.path.join(EV, 'write', 't14-results.json'),
    os.path.join(EV, 'write', 't8-5-results.json'),
]
by_id = {}
extras = []
for f in files:
    d = json.load(open(f, encoding='utf-8'))
    for r in d.get('results', []):
        rid = r['id']
        if rid in ('T7-prefix', 'T12-0', 'T2-backend-40001'):
            extras.append(r)
            continue
        if rid == 'T13/T14':
            continue
        if rid == 'T8-5' and by_id.get('T8-5', {}).get('status') == 'pass':
            continue
        by_id[rid] = r

expected = []
for i in range(1, 6):
    expected.append('T1-%d' % i)
for i in range(1, 5):
    expected.append('T2-%d' % i)
for i in range(1, 6):
    expected.append('T3-%d' % i)
expected += ['T4-a-1', 'T4-a-2', 'T4-b-1', 'T4-b-2', 'T4-b-3']
for i in range(1, 4):
    expected.append('T5-%d' % i)
for i in range(1, 6):
    expected.append('T6-%d' % i)
for i in range(1, 7):
    expected.append('T7-%d' % i)
for i in range(1, 6):
    expected.append('T8-%d' % i)
for i in range(1, 6):
    expected.append('T9-%d' % i)
for i in range(1, 6):
    expected.append('T11-%d' % i)
for i in range(1, 5):
    expected.append('T12-%d' % i)
for i in range(1, 4):
    expected.append('T13-%d' % i)
for i in range(1, 3):
    expected.append('T14-%d' % i)
for i in range(1, 5):
    expected.append('T15-%d' % i)
for i in range(1, 5):
    expected.append('T16-%d' % i)
for i in range(1, 4):
    expected.append('T17-%d' % i)

missing = [x for x in expected if x not in by_id]
print('expected', len(expected), 'covered', len(by_id), 'missing', missing)
status = {}
for x in expected:
    status[by_id[x]['status']] = status.get(by_id[x]['status'], 0) + 1
print('status', status)
print('extras/sub:', [(e['id'], e['status']) for e in extras])
print('sub T9-2b:', by_id.get('T9-2b', {}).get('status'), '| T12-3b:', by_id.get('T12-3b', {}).get('status'))

out = {
    'pointCount': len(expected),
    'covered': len([x for x in expected if x in by_id]),
    'statusCounts': status,
    'passRate': (status.get('pass', 0) / (status.get('pass', 0) + status.get('fail', 0))) if (status.get('pass', 0) + status.get('fail', 0)) else None,
    'points': {x: by_id.get(x) for x in expected},
    'subScenarios': {k: by_id.get(k) for k in ('T9-2b', 'T12-3b') if k in by_id},
    'extras': extras,
}
json.dump(out, open(os.path.join(EV, 'final-68-results.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
print('saved final-68-results.json')
