import asyncio,re,os
from pathlib import Path
from playwright.async_api import async_playwright,expect
expect.set_options(timeout=15000)
ROOT=Path(__file__).parent
password=os.environ['GHAF_TEST_PASSWORD']
async def main():
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(headless=True)
  context=await browser.new_context(viewport={'width':1280,'height':1800})
  page=await context.new_page();errors=[]
  page.on('pageerror',lambda e:errors.append(str(e)))
  try:
   await page.goto('http://localhost:8080/login',wait_until='domcontentloaded')
   await page.get_by_role('tab',name='Staff',exact=True).click()
   await page.get_by_label('User ID',exact=True).fill('CO-01')
   await page.get_by_label('Password',exact=True).fill(password)
   await page.get_by_role('button',name='Sign in',exact=True).click()
   await expect(page.get_by_role('button',name=re.compile('^(Account|الحساب)$'))).to_be_visible()
   await page.get_by_role('button',name='English',exact=True).click()
   await page.get_by_role('button',name='Insights',exact=True).click()
   await expect(page.get_by_test_id('blocked-count')).to_be_visible()
   before=int(await page.get_by_test_id('blocked-count').inner_text())
   await page.get_by_role('button',name='Find customer',exact=True).click()
   await page.get_by_label('Customer',exact=True).select_option('CU-00442')
   await expect(page.get_by_role('button',name='Ask for another document',exact=True)).to_be_visible()
   await page.get_by_role('button',name='Ask for another document',exact=True).click()
   dialog=page.get_by_role('dialog')
   await dialog.get_by_role('combobox',name='Document',exact=True).select_option('ADR')
   await dialog.get_by_label('Reason',exact=True).fill('Verify held-copy safeguard')
   await dialog.get_by_label('Customer reason · English',exact=True).fill('Please send the document.')
   await dialog.get_by_label('Customer reason · Arabic',exact=True).fill('يرجى إرسال المستند.')
   await dialog.get_by_role('button',name='Submit proposal',exact=True).click()
   await expect(dialog.get_by_role('alert')).to_have_text('We hold a valid copy. Doc07 s6: we use it again.')
   await dialog.get_by_role('button',name='Submit proposal',exact=True).click()
   await expect(dialog.get_by_role('alert')).to_have_text('We hold a valid copy. Doc07 s6: we use it again.')
   await expect(dialog.get_by_role('button',name='Submit proposal',exact=True)).to_be_enabled()
   await dialog.get_by_role('button',name='Cancel',exact=True).click()
   await page.get_by_role('button',name='Insights',exact=True).click()
   await expect(page.get_by_test_id('blocked-count')).to_have_text(str(before+1))
   print('Verified real held-valid block, committed audit, retry count remains one')
   oldest=page.get_by_role('region',name='Oldest open ticket',exact=True).get_by_role('link')
   await oldest.click()
   await expect(page.get_by_role('heading',name=re.compile('TK-'))).to_be_visible()
   print('Oldest-ticket link opened existing ticket view')
   assert not errors,errors
  except Exception:
   print(re.sub(r'(textbox "Password"[^:\n]*:)[^\n]*', r'\1 [withheld]', await page.locator('body').aria_snapshot()));await page.screenshot(path=str(ROOT/'failure.png'),mask=[page.get_by_label('Password',exact=True)]);raise
  await browser.close()
asyncio.run(main())
