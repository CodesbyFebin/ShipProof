"""Test-only UI smoke; run using npm run dev -- --config tests/browser/vite.browser.config.ts."""
import json, os, tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.environ.get('CHROMIUM_PATH'),args=['--no-sandbox'])
    page=browser.new_page(viewport={'width':1280,'height':900},accept_downloads=True)
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.goto('http://127.0.0.1:4173')
    expect(page.get_by_role('heading',name='No assessment yet')).to_be_visible()
    page.get_by_label('Jira project key').fill('ENG')
    page.get_by_label('Fix version ID').fill('100')
    page.get_by_label('Decision page ID').fill('200')
    page.get_by_label('Requirement page ID').fill('201')
    page.get_by_label('Reviewed requirement revision').fill('1')
    page.get_by_label('Reviewed decision revision').fill('3')
    page.get_by_label('Engineering verification issue').fill('ENG-102')
    page.get_by_role('button',name='Assess release',exact=True).click()
    expect(page.get_by_role('heading',name='HOLD',exact=True)).to_be_visible()
    expect(page.get_by_text('OPS-142',exact=True).first).to_be_visible()
    screenshot_dir = os.environ.get('SHIPPROOF_SCREENSHOTS')
    if screenshot_dir: page.screenshot(path=Path(screenshot_dir)/'hold-desktop.png',full_page=True)
    page.get_by_role('button',name='Needs attention').click()
    expect(page.get_by_text('1 of 2 visible work items')).to_be_visible()
    page.get_by_role('button',name='Reassess release').click()
    expect(page.get_by_role('heading',name='REVIEW READY')).to_be_visible()
    with page.expect_download() as d:
        page.get_by_role('button',name='Download JSON').click()
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/'receipt.json'; d.value.save_as(path)
        page.get_by_role('button',name='Verify receipt').click()
        page.get_by_label('Evidence receipt (JSON)').set_input_files(path)
        expect(page.get_by_text('Digest and policy replay match.',exact=False)).to_be_visible()
        data=json.loads(path.read_text());data['evidence']['base']['jira']['issues'][0]['summary']='tampered';path.write_text(json.dumps(data))
        page.get_by_label('Evidence receipt (JSON)').set_input_files(path)
        expect(page.get_by_text('Invalid receipt:',exact=False)).to_be_visible()
    page.get_by_role('button',name='Release workspace').click()
    page.get_by_label('Jira project key').fill('FAIL')
    expect(page.get_by_role('heading',name='REVIEW READY')).to_have_count(0)
    page.get_by_role('button',name='Assess release',exact=True).click()
    expect(page.get_by_text('No assessment was produced.',exact=False)).to_be_visible()
    page.get_by_label('Jira project key').fill('ENG')
    page.set_viewport_size({'width':375,'height':812})
    page.get_by_role('button',name='Assess release',exact=True).click()
    expect(page.get_by_role('heading',name='REVIEW READY')).to_be_visible()
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), 'Horizontal page overflow'
    if screenshot_dir: page.screenshot(path=Path(screenshot_dir)/'ready-mobile.png',full_page=True)
    assert not errors, errors
    browser.close()
print('Browser smoke passed (test-only bridge): HOLD, READY, filtering, export, verification, tamper rejection, failure, mobile layout.')
