import base64
import json


def test_first_dashboard_visit_returns_attendee_with_no_labs(client):
    response = client.get('/labs/my', headers={'X-User-Id': 'new-user'})

    assert response.status_code == 200
    data = response.json()
    assert data['role'] == 'attendee'
    assert data['hosted_lab'] is None
    assert data['joined_labs'] == []
    assert data['selected_lab_id'] is None


def test_create_lab_sets_host_role_and_cookie(client):
    create = client.post('/labs/create', json={'user_id': 'u1', 'name': 'Alpha Lab'})

    assert create.status_code == 200
    payload = create.json()
    assert payload['lab']['name'] == 'Alpha Lab'
    assert payload['lab']['host_id'] == 'u1'
    assert payload['selected_lab_id'] == payload['lab']['id']
    assert 'lab_session=' in create.headers.get('set-cookie', '')

    me = client.get('/labs/my')
    data = me.json()
    assert data['role'] == 'host'
    assert data['hosted_lab']['id'] == payload['lab']['id']
    assert data['selected_lab_id'] == payload['lab']['id']


def test_host_can_create_only_one_lab(client):
    first = client.post('/labs/create', json={'user_id': 'u2', 'name': 'First'})
    second = client.post('/labs/create', json={'user_id': 'u2', 'name': 'Second'})

    assert first.status_code == 200
    assert second.status_code == 400


def test_attendee_cannot_create_lab_after_joining(client):
    host = client.post('/labs/create', json={'user_id': 'host-1', 'name': 'Host Lab'})
    invite = host.json()['lab']['invite_code']

    client.post('/labs/join', json={'user_id': 'u3', 'invite_code': invite})
    create_attempt = client.post('/labs/create', json={'user_id': 'u3', 'name': 'Should Fail'})

    assert create_attempt.status_code == 403


def test_attendee_can_join_multiple_labs_and_switch_selected(client):
    host1 = client.post('/labs/create', json={'user_id': 'host-a', 'name': 'Lab A'})
    invite1 = host1.json()['lab']['invite_code']

    host2 = client.post('/labs/create', json={'user_id': 'host-b', 'name': 'Lab B'})
    invite2 = host2.json()['lab']['invite_code']

    join1 = client.post('/labs/join', json={'user_id': 'u4', 'invite_code': invite1})
    join2 = client.post('/labs/join', json={'user_id': 'u4', 'invite_code': invite2})

    assert join1.status_code == 200
    assert join2.status_code == 200

    me_before = client.get('/labs/my')
    data_before = me_before.json()
    assert data_before['role'] == 'attendee'
    assert len(data_before['joined_labs']) == 2

    second_lab_id = join2.json()['lab']['id']
    switched = client.post('/labs/switch', json={'selected_lab_id': second_lab_id})
    assert switched.status_code == 200

    me_after = client.get('/labs/my')
    data_after = me_after.json()
    assert data_after['selected_lab_id'] == second_lab_id


def test_host_cannot_join_other_labs(client):
    host = client.post('/labs/create', json={'user_id': 'u5', 'name': 'Owned'})
    assert host.status_code == 200

    other = client.post('/labs/create', json={'user_id': 'other-host', 'name': 'Other'})
    invite = other.json()['lab']['invite_code']

    join_attempt = client.post('/labs/join', json={'user_id': 'u5', 'invite_code': invite})
    assert join_attempt.status_code == 403


def test_switch_fails_for_non_member_attendee_lab(client):
    host1 = client.post('/labs/create', json={'user_id': 'host-c', 'name': 'Lab C'})
    invite1 = host1.json()['lab']['invite_code']

    host2 = client.post('/labs/create', json={'user_id': 'host-d', 'name': 'Lab D'})
    lab2_id = host2.json()['lab']['id']

    client.post('/labs/join', json={'user_id': 'u6', 'invite_code': invite1})
    switch_attempt = client.post('/labs/switch', json={'selected_lab_id': lab2_id})

    assert switch_attempt.status_code == 404


def test_host_cannot_switch_to_attendee_lab(client):
    host = client.post('/labs/create', json={'user_id': 'host-z', 'name': 'Owned'})
    own_lab_id = host.json()['lab']['id']

    allowed = client.post('/labs/switch', json={'selected_lab_id': own_lab_id})
    forbidden = client.post('/labs/switch', json={'selected_lab_id': 'lab-not-owned'})

    assert allowed.status_code == 200
    assert forbidden.status_code == 403


def test_my_labs_works_from_cookie_without_header(client):
    client.post('/labs/create', json={'user_id': 'cookie-user', 'name': 'Cookie Lab'})
    me = client.get('/labs/my')

    assert me.status_code == 200
    data = me.json()
    assert data['role'] == 'host'
    assert data['hosted_lab']['name'] == 'Cookie Lab'


def test_join_with_invalid_invite_code_returns_404(client):
    response = client.post('/labs/join', json={'user_id': 'u404', 'invite_code': 'BADCODE'})
    assert response.status_code == 404


def test_create_lab_with_blank_name_uses_default(client):
    created = client.post('/labs/create', json={'user_id': 'blank-name-user', 'name': '   '})
    assert created.status_code == 200
    assert created.json()['lab']['name'] == 'Untitled Lab'


def test_session_cookie_contains_only_user_and_selected_lab(client):
    created = client.post('/labs/create', json={'user_id': 'cookie-shape', 'name': 'Shape Lab'})
    cookie_header = created.headers.get('set-cookie', '')
    assert 'lab_session=' in cookie_header

    cookie_value = cookie_header.split('lab_session=', 1)[1].split(';', 1)[0]
    decoded = base64.urlsafe_b64decode(cookie_value.encode('utf-8')).decode('utf-8')
    payload = json.loads(decoded)

    assert sorted(payload.keys()) == ['selected_lab_id', 'user_id']
    assert payload['user_id'] == 'cookie-shape'
    assert isinstance(payload['selected_lab_id'], str)


def test_current_lab_members_includes_joined_attendee_display_name(client):
    host = client.post('/labs/create', json={'user_id': 'host-members', 'name': 'Members Lab'})
    invite = host.json()['lab']['invite_code']

    join = client.post(
        '/labs/join',
        json={'user_id': 'attendee-1', 'invite_code': invite, 'display_name': 'Alice Doe'},
    )
    assert join.status_code == 200

    current = client.get('/labs/current')
    assert current.status_code == 200

    members = current.json()['members']
    names = [m['name'] for m in members]
    assert 'host-members' in names
    assert 'Alice Doe' in names


def test_lab_definition_default_and_host_update(client):
    created = client.post('/labs/create', json={'user_id': 'def-host', 'name': 'Definition Lab'})
    assert created.status_code == 200
    assert created.json()['lab']['definition'] == 'A collaborative research lab.'

    updated = client.post('/labs/settings/definition', json={'definition': 'Short custom definition'})
    assert updated.status_code == 200
    assert updated.json()['lab']['definition'] == 'Short custom definition'

    current = client.get('/labs/current')
    assert current.status_code == 200
    assert current.json()['lab']['definition'] == 'Short custom definition'


def test_attendee_cannot_update_definition(client):
    host = client.post('/labs/create', json={'user_id': 'def-host-2', 'name': 'Host Lab'})
    invite = host.json()['lab']['invite_code']

    attendee_client = client
    join = attendee_client.post(
        '/labs/join',
        json={'user_id': 'def-attendee', 'invite_code': invite, 'display_name': 'Def Attendee'},
    )
    assert join.status_code == 200

    forbidden = attendee_client.post('/labs/settings/definition', json={'definition': 'No rights'})
    assert forbidden.status_code == 403


def test_host_settings_endpoints_work_and_enforce_permissions(client):
    from fastapi.testclient import TestClient
    from app.main import app

    with TestClient(app) as host_client, TestClient(app) as attendee_client:
        created = host_client.post('/labs/create', json={'user_id': 'host-admin', 'name': 'Admin Lab'})
        assert created.status_code == 200
        old_code = created.json()['lab']['invite_code']

        joined = attendee_client.post(
            '/labs/join',
            json={'user_id': 'member-a', 'invite_code': old_code, 'display_name': 'Member A'},
        )
        assert joined.status_code == 200

        renamed = host_client.post('/labs/settings/rename', json={'new_name': 'Renamed Lab'})
        assert renamed.status_code == 200
        assert renamed.json()['lab']['name'] == 'Renamed Lab'

        new_code_resp = host_client.post('/labs/settings/invite-code')
        assert new_code_resp.status_code == 200
        assert new_code_resp.json()['invite_code'] != old_code

        removed = host_client.post('/labs/settings/remove-member', json={'attendee_user_id': 'member-a'})
        assert removed.status_code == 200

        current = host_client.get('/labs/current')
        members_after = current.json()['members']
        assert all(m['user_id'] != 'member-a' for m in members_after)

        # Non-host cannot rename.
        forbidden = attendee_client.post('/labs/settings/rename', json={'new_name': 'Nope'})
        assert forbidden.status_code in (400, 403)
