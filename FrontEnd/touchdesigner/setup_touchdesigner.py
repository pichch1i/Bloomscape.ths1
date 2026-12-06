"""Run in TouchDesigner's Textport using the command in README.md."""

from pathlib import Path


def install(parent_path):
    folder = Path(__file__).resolve().parent
    callback_source = (folder / 'web_client_callbacks.py').read_text(encoding='utf-8')
    parent = op(parent_path)
    if parent is None:
        raise ValueError('TouchDesigner container not found: ' + parent_path)
    feed = parent.op('bloomscape_feed')
    if feed is None:
        feed = parent.create('baseCOMP', 'bloomscape_feed')
        feed.store('bloomscape_managed', True)
    elif not feed.fetch('bloomscape_managed', False, search=False):
        raise ValueError('bloomscape_feed already exists in ' + parent_path)

    result = feed.op('flower_result') or feed.create('tableDAT', 'flower_result')
    if not result.numRows:
        result.appendRow(['key', 'value'])
    result.nodeX = 250
    switch = feed.op('flower_switch') or feed.create('switchTOP', 'flower_switch')
    switch.nodeX = 500
    output = feed.op('out1') or feed.create('outTOP', 'out1')
    output.nodeX = 750
    switch.outputConnectors[0].connect(output.inputConnectors[0])

    callbacks = feed.op('flower_callbacks') or feed.create('textDAT', 'flower_callbacks')
    callbacks.text = callback_source
    callbacks.nodeY = -180
    client = feed.op('flower_api') or feed.create('webclientDAT', 'flower_api')
    client.par.callbacks = callbacks.name
    client.store('flower_config_path', str(folder.parent / '.env.touchdesigner.local'))
    client.storeStartupValue('next_flower_poll', 0)

    clock = feed.op('flower_poll') or feed.create('executeDAT', 'flower_poll')
    clock.nodeX = 250
    clock.nodeY = -180
    clock.text = """def onFrameStart(frame):
    op('flower_callbacks').module.poll(op('flower_api'))
    return
"""
    clock.par.framestart = True
    print('Bloomscape feed ready at ' + feed.path)


install(globals().get('BLOOMSCAPE_PARENT', '/project1'))
