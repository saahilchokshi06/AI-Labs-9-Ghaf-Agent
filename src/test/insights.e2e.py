import asyncio,re,os
from datetime import date
from pathlib import Path
from playwright.async_api import async_playwright,expect
expect.set_options(timeout=15000)
ROOT=Path(__file__).parent
password=os.environ['GHAF_TEST_PASSWORD']
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(headless=True)
  for actor in ['SO-01','CO-01','SCO-01']:
   context=await browser.new_context(viewport={'width':1280,'height':1800},accept_downloads=True)
   page=await context.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
   try:
    await page.goto('http://localhost:8080/login',wait_until='domcontentloaded')
    await page.get_by_role('tab',name='Staff',exact=True).click()
    await page.get_by_label('User ID',exact=True).fill(actor)
    await page.get_by_label('Password',exact=True).fill(password)
    await page.get_by_role('button',name='Sign in',exact=True).click()
    await expect(page.get_by_role('button',name=re.compile('^(Account|الحساب)$'))).to_be_visible()
    await page.get_by_role('button',name='English',exact=True).click()
    await page.get_by_role('button',name='Insights',exact=True).click()
    panel=page.get_by_test_id('staff-insights')
    await expect(panel).to_be_visible()
    await expect(page.get_by_test_id('held-baseline')).to_have_text('3,340 of 5,529 (60%)')
    await expect(page.get_by_test_id('asked-baseline')).to_have_text('262 of 874 (30%)')
    await expect(page.get_by_test_id('agreement-baseline')).to_have_text('6,405 of 6,825 (94%)')
    assert (date.fromisoformat(await panel.get_by_label('To',exact=True).input_value())-date.fromisoformat(await panel.get_by_label('From',exact=True).input_value())).days==29
    print(actor,'baselines verified')
    if actor=='SO-01':
     chart=panel.get_by_role('region',name='Requests by document',exact=True)
     async with page.expect_download() as di:
      await chart.get_by_role('button',name='Download CSV',exact=True).click()
     download=await di.value;await download.save_as(ROOT/'documents.csv')
     csv=(ROOT/'documents.csv').read_text();assert '"ADR"' in csv and '"75"' in csv
     await panel.get_by_label('Document',exact=True).select_option('ADR')
     await expect(page.get_by_test_id('agreement-baseline')).not_to_have_text('6,405 of 6,825 (94%)')
     await expect(chart.get_by_text('ADR',exact=True)).to_be_visible()
     await expect(chart.get_by_text('TL',exact=True)).to_have_count(0)
     async with page.expect_download() as di:
      await chart.get_by_role('button',name='Download CSV',exact=True).click()
     filtered=await di.value;await filtered.save_as(ROOT/'filtered.csv')
     filtered_csv=(ROOT/'filtered.csv').read_text();assert len(filtered_csv.splitlines())==2 and '"ADR"' in filtered_csv and '"75"' in filtered_csv
     await page.reload(wait_until='domcontentloaded')
     await expect(panel.get_by_label('Document',exact=True)).to_have_value('ADR')
     await panel.get_by_label('Document',exact=True).select_option('')
     await expect(page.get_by_test_id('held-baseline')).to_have_text('3,340 of 5,529 (60%)')
     await panel.get_by_label('From',exact=True).fill('2026-12-14')
     await expect(panel.get_by_label('From',exact=True)).to_have_value('2026-12-14')
     await expect(panel).to_have_attribute('aria-busy','false')
     await panel.get_by_label('Ticket type',exact=True).select_option('callback')
     await expect(panel).to_have_attribute('aria-busy','false')
     await expect(page.get_by_test_id('held-baseline')).to_have_text('3,340 of 5,529 (60%)')
     await panel.get_by_label('Ticket type',exact=True).select_option('')
     await expect(panel).to_have_attribute('aria-busy','false')
     for lang in ['en','ar']:
      await page.get_by_role('button',name='English' if lang=='en' else 'العربية',exact=True).click()
      await expect(panel.get_by_role('heading',name='Insights' if lang=='en' else 'الرؤى',exact=True)).to_be_visible()
      for width in [1280,640,375]:
       await page.set_viewport_size({'width':width,'height':1800})
       await expect(panel).to_be_visible()
       assert await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1'),f'overflow {lang} {width}'
       await page.screenshot(path=str(ROOT/f'{lang}-{width}.png'))
       print('layout',lang,width,'verified')
     await page.get_by_role('button',name='English',exact=True).click()
     await page.get_by_role('button',name='Dark theme',exact=True).click()
     await page.get_by_role('button',name='Larger text',exact=True).click()
     await page.set_viewport_size({'width':640,'height':1800})
     await expect(panel.get_by_role('heading',name='Insights',exact=True)).to_be_visible()
     assert await page.evaluate('document.documentElement.scrollWidth<=window.innerWidth+1')
     await page.screenshot(path=str(ROOT/'dark-large-200.png'))
     print('CSV, filters, dark/larger text verified')
    assert not errors,errors
   except Exception:
    print(re.sub(r'(textbox "Password"[^:\n]*:)[^\n]*', r'\1 [withheld]', await page.locator('body').aria_snapshot()));await page.screenshot(path=str(ROOT/'failure.png'),mask=[page.get_by_label('Password',exact=True)]);print('runtime errors',errors);raise
   finally: await context.close()
  await browser.close()
asyncio.run(main())
