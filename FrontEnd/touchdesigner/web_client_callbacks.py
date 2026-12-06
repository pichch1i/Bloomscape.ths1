import json
import os
from pathlib import Path
from time import monotonic
from urllib.parse import urlsplit


_last_event_id = None
_nickname_max_length = 7
_flower_indices = {
    'sunflower': 0,
    'peach_rose': 1,
    'daisy': 2,
    'striped_carnation': 3,
    'globe_thistle': 4,
    # Legacy IDs are retained so historical queued events remain readable.
    'lavender': 1,
    'dandelion': 4,
}


def _as_int(value, fallback=0):
    try:
        return int(value)
    except Exception:
        return fallback


def _normalize_event(event):
    if not isinstance(event, dict):
        debug('Flower API skipped a non-object event')
        return None

    event_id = str(event.get('eventId') or '').strip()
    flower_id = str(event.get('flowerId') or '').strip()

    if not event_id or flower_id not in _flower_indices:
        debug('Flower API skipped an invalid event:', event_id, flower_id)
        return None

    normalized = dict(event)
    normalized['eventId'] = event_id
    normalized['flowerId'] = flower_id
    normalized['visualIndex'] = _flower_indices[flower_id]
    normalized['flower'] = str(event.get('flower') or '').strip()
    normalized['flowerNickname'] = str(
        event.get('flowerNickname') or ''
    ).strip()[:_nickname_max_length]
    normalized['displayName'] = str(
        event.get('displayName')
        or normalized['flowerNickname']
        or normalized['flower']
    ).strip()
    normalized['hasNickname'] = int(bool(normalized['flowerNickname']))
    return normalized


def _process_event(event):
    global _last_event_id

    event = _normalize_event(event)

    if event is None:
        return False

    event_id = event['eventId']

    if not event_id or event_id == _last_event_id:
        return False

    result_table = op('flower_result')

    if result_table is not None:
        result_table.clear()
        result_table.appendRow(['key', 'value'])

        for key in (
            'eventId',
            'eventType',
            'submissionId',
            'emotion',
            'flowerId',
            'flower',
            'resultTitle',
            'visualIndex',
            'flowerNickname',
            'displayName',
            'hasNickname',
            'nicknameSubmittedAt',
            'submittedAt',
        ):
            result_table.appendRow([key, event.get(key, '')])

    flower_switch = op('flower_switch')

    if flower_switch is not None:
        flower_switch.par.index = event['visualIndex']

    _last_event_id = event_id
    event_handler = op('flower_event_handler')
    if event_handler is not None:
        try:
            event_handler.module.onFlowerEvent(event)
        except Exception as error:
            debug('Flower event handler failed:', error)

    debug(
        'New flower result:',
        event.get('flowerId'),
        event.get('emotion'),
        event.get('flowerNickname', ''),
    )
    return True


def _update_cursor_url(webClientDAT, cursor):
    for parameter_name in ('url', 'requesturl', 'uri'):
        parameter = getattr(webClientDAT.par, parameter_name, None)

        if parameter is None:
            continue

        current_url = str(parameter.eval())

        if 'action=events' not in current_url:
            return

        base_url = current_url.split('&after=', 1)[0]
        parameter.val = base_url + '&after=' + str(cursor)
        return


def poll(webClientDAT):
    # The Execute DAT calls this every frame. Use wall time and one request at a time.
    now = monotonic()
    if webClientDAT.connections or now < webClientDAT.fetch('next_flower_poll', 0, search=False):
        return

    webClientDAT.store('next_flower_poll', now + 1.5)
    try:
        config = {}
        config_path = webClientDAT.fetch('flower_config_path', '', search=False)
        project_config = Path(project.folder) / '.env.touchdesigner.local'
        if project_config.is_file():
            config_path = project_config
        if config_path:
            for line in Path(config_path).read_text(encoding='utf-8-sig').splitlines():
                if line.strip() and not line.lstrip().startswith('#') and '=' in line:
                    name, value = line.split('=', 1)
                    config[name.strip()] = value.strip().strip('"').strip("'")

        url = os.environ.get('SUPABASE_QUIZ_API_URL') or config.get('SUPABASE_QUIZ_API_URL', '')
        key = os.environ.get('TOUCHDESIGNER_API_KEY') or config.get('TOUCHDESIGNER_API_KEY', '')
        endpoint = urlsplit(url)
        if endpoint.scheme != 'https' or not (endpoint.hostname or '').endswith('.supabase.co'):
            raise ValueError('Set SUPABASE_QUIZ_API_URL to the Supabase HTTPS endpoint')
        if not key:
            raise ValueError('Set TOUCHDESIGNER_API_KEY on this machine')

        params = {'action': 'events'}
        cursor = webClientDAT.fetch('flower_cursor', None, search=False)
        if cursor is not None:
            params['after'] = str(cursor)
        webClientDAT.request(
            endpoint._replace(query='', fragment='').geturl(), 'GET',
            header={'x-touchdesigner-key': key}, pars=params, timeout=5000,
        )
    except (OSError, ValueError) as error:
        webClientDAT.store('next_flower_poll', now + 10)
        debug('Flower feed configuration:', error)


def onConnect(webClientDAT):
    return


def onDisconnect(webClientDAT):
    return


def onResponse(webClientDAT, statusCode, headerDict, data):
    code = statusCode.get('code', 0) if isinstance(statusCode, dict) else statusCode

    if _as_int(code, 0) != 200:
        debug('Flower API HTTP error:', statusCode)
        return

    try:
        payload = json.loads(data)
    except Exception as error:
        debug('Flower API JSON error:', error)
        return

    if not isinstance(payload, dict):
        debug('Flower API error: response must be an object')
        return

    if not payload.get('ok'):
        debug('Flower API error:', payload.get('error', 'unknown_error'))
        return

    if 'events' in payload:
        events = payload.get('events') or []

        if not isinstance(events, list):
            debug('Flower API error: events must be a list')
            return

        cursor = payload.get('cursor')
        previous_cursor = webClientDAT.fetch('flower_cursor', None, search=False)
        if not isinstance(cursor, int) or cursor < 0 or (
            previous_cursor is not None and cursor < previous_cursor
        ):
            debug('Flower API ignored an invalid or stale cursor')
            return

        for event in events:
            _process_event(event)

        webClientDAT.store('flower_cursor', cursor)
        if not webClientDAT.fetch('flower_config_path', '', search=False):
            _update_cursor_url(webClientDAT, cursor)
        return

    if not payload.get('hasResult'):
        return

    _process_event(payload)

    return
