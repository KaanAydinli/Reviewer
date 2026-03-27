import base64
import json
from fastapi.testclient import TestClient
from app.main import app

def _decode_cookie_session(client: TestClient) -> dict:
    from app.config import get_settings
    settings = get_settings()
    cookie_val = client.cookies.get(settings.LAB_SESSION_COOKIE)
    if not cookie_val:
        return {}
    decoded = base64.urlsafe_b64decode(cookie_val.encode()).decode()
    return json.loads(decoded)

def test_first_dashboard_visit_returns_unauthorized(client):
    # No cookie present, should get 401
    response = client.get('/labs/my')
    assert response.status_code == 401

def test_create_lab_sets_host_role_and_cookie(client):
    # simulate a login flow setting a session cookie (or we can just mock it)
    # The current routes require the cookie. But wait, we modified _require_session to read from LAB_SESSION_COOKIE directly for now.
    from app.config import get_settings
    settings = get_settings()
    
    # Manually set cookie to simulate logged in user
    payload = {"user_id": "u1", "selected_lab_id": None}
    enc = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode()
    client.cookies.set(settings.LAB_SESSION_COOKIE, enc)

    create = client.post('/labs/create', json={'name': 'Alpha Lab'})
    assert create.status_code == 200
    data = create.json()
    assert data['lab']['name'] == 'Alpha Lab'
    assert data['lab']['host_id'] == 'u1'
    
    # Check session
    me = client.get('/labs/my')
    me_data = me.json()
    assert me_data['role'] == 'host'
    assert me_data['hosted_lab']['id'] == data['lab']['id']
    assert me_data['selected_lab_id'] == data['lab']['id']

def test_host_can_create_only_one_lab(client):
    from app.config import get_settings
    settings = get_settings()
    payload = {"user_id": "u2"}
    client.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps(payload).encode()).decode())
    
    first = client.post('/labs/create', json={'name': 'First'})
    assert first.status_code == 200
    
    second = client.post('/labs/create', json={'name': 'Second'})
    assert second.status_code == 403

def test_attendee_cannot_create_lab_after_joining(client):
    from app.config import get_settings
    settings = get_settings()
    
    # Host creates lab
    client.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "host-1"}).encode()).decode())
    host = client.post('/labs/create', json={'name': 'Host Lab'})
    invite = host.json()['lab']['invite_code']

    # Attendee joins
    attendee_client = TestClient(app)
    attendee_client.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "u3"}).encode()).decode())
    attendee_client.post('/labs/join', json={'invite_code': invite})
    
    # Attendee tries to create lab
    create_attempt = attendee_client.post('/labs/create', json={'name': 'Should Fail'})
    assert create_attempt.status_code == 403

def test_attendee_can_join_multiple_labs_and_switch(client):
    from app.config import get_settings
    settings = get_settings()
    
    client1 = TestClient(app)
    client1.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "host-a"}).encode()).decode())
    host1 = client1.post('/labs/create', json={'name': 'Lab A'})
    invite1 = host1.json()['lab']['invite_code']

    client2 = TestClient(app)
    client2.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "host-b"}).encode()).decode())
    host2 = client2.post('/labs/create', json={'name': 'Lab B'})
    invite2 = host2.json()['lab']['invite_code']

    attendee = TestClient(app)
    attendee.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "u4"}).encode()).decode())
    
    join1 = attendee.post('/labs/join', json={'invite_code': invite1})
    join2 = attendee.post('/labs/join', json={'invite_code': invite2})
    assert join1.status_code == 200
    assert join2.status_code == 200

    me = attendee.get('/labs/my')
    assert me.json()['role'] == 'attendee'
    assert len(me.json()['joined_labs']) == 2
    
    second_lab_id = join2.json()['lab_id']
    switched = attendee.post('/labs/switch', json={'selected_lab_id': second_lab_id})
    assert switched.status_code == 200
    assert attendee.get('/labs/my').json()['selected_lab_id'] == second_lab_id

def test_host_cannot_join_other_labs(client):
    from app.config import get_settings
    settings = get_settings()
    
    host1 = TestClient(app)
    host1.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "u5"}).encode()).decode())
    host1.post('/labs/create', json={'name': 'Owned'})

    host2 = TestClient(app)
    host2.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "other-host"}).encode()).decode())
    other = host2.post('/labs/create', json={'name': 'Other'})
    invite = other.json()['lab']['invite_code']

    join_attempt = host1.post('/labs/join', json={'invite_code': invite})
    assert join_attempt.status_code == 403

def test_host_settings_endpoints_work_and_enforce_permissions():
    from app.config import get_settings
    settings = get_settings()
    
    host_client = TestClient(app)
    host_client.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "host-admin"}).encode()).decode())
    
    attendee_client = TestClient(app)
    attendee_client.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "member-a"}).encode()).decode())

    created = host_client.post('/labs/create', json={'name': 'Admin'})
    old_code = created.json()['lab']['invite_code']
    
    attendee_client.post('/labs/join', json={'invite_code': old_code})
    
    renamed = host_client.patch('/labs/settings', json={'name': 'Renamed Lab'})
    assert renamed.status_code == 200
    assert renamed.json()['lab']['name'] == 'Renamed Lab'
    
    new_code_resp = host_client.post('/labs/settings/invite-code')
    assert new_code_resp.status_code == 200
    assert new_code_resp.json()['invite_code'] != old_code
    
    removed = host_client.post('/labs/settings/remove-member', json={'attendee_user_id': 'member-a'})
    assert removed.status_code == 200
    
    # Attendee cannot patch
    forbidden = attendee_client.patch('/labs/settings', json={'name': 'Nope'})
    assert forbidden.status_code == 403

def test_attendee_can_leave_lab():
    from app.config import get_settings
    settings = get_settings()
    
    host = TestClient(app)
    host.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "host-leave"}).encode()).decode())
    created = host.post('/labs/create', json={'name': 'Leave Me'})
    invite = created.json()['lab']['invite_code']
    lab_id = created.json()['lab']['id']
    
    attendee = TestClient(app)
    attendee.cookies.set(settings.LAB_SESSION_COOKIE, base64.urlsafe_b64encode(json.dumps({"user_id": "leaver"}).encode()).decode())
    attendee.post('/labs/join', json={'invite_code': invite})
    
    me = attendee.get('/labs/my')
    assert len(me.json()['joined_labs']) == 1
    
    left = attendee.post('/labs/leave')
    assert left.status_code == 200
    
    me_after = attendee.get('/labs/my')
    assert len(me_after.json()['joined_labs']) == 0
    assert me_after.json()['selected_lab_id'] is None
