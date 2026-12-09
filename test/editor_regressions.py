"""Executar com python test/editor_regressions.py (Playwright e Chromium)."""

import json
import os
from pathlib import Path
import tempfile
import unittest

from playwright.sync_api import expect, sync_playwright


ROOT = Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "test" / "fixtures"
NATIVE = """
window.native = {
    getPendingOpen: async () => null,
    onOpenPath: cb => { window.externalOpen = cb; },
    readPath: async path => ({path, data: window.externalData}),
    autosaveRead: async () => null,
    autosaveWrite: async () => {},
    historySave: async () => {},
    save: async options => {
        window.saveOptions = options;
        return window.saveResult;
    },
};
"""


class EditorRegressions(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.playwright = sync_playwright().start()
        cls.browser = cls.playwright.chromium.launch(
            executable_path=os.environ.get("CANJA_TEST_CHROMIUM"),
        )

    @classmethod
    def tearDownClass(cls):
        cls.browser.close()
        cls.playwright.stop()

    def setUp(self):
        self.page = self.browser.new_page(viewport={"width": 1280, "height": 850})
        self.page.set_default_timeout(5000)
        self.addCleanup(self.page.close)
        self.dialog = self.page.locator("#unsavedDialog")

    def start(self):
        self.page.goto((ROOT / "app" / "index.html").as_uri())
        self.page.wait_for_function("window.__jr")

    def test_paper_presets_follow_the_unit_in_both_size_panels(self):
        self.start()

        def check_panel(panel):
            conversion = panel.get_by_text("Conversão a 96 dpi", exact=True)
            a4 = panel.locator('[data-n="A4"]')
            panel.get_by_role("tab", name="ISO 216").click()
            panel.locator('[data-u="mm"]').click()
            expect(conversion).to_be_hidden()
            expect(a4.locator("span")).to_have_text("210 × 297 mm")

            panel.locator('[data-u="px"]').click()
            expect(conversion).to_be_visible()
            expect(a4.locator("span")).to_have_text("794 × 1123 px")
            panel.locator('[data-o="landscape"]').click()
            a4.click()
            expect(panel.locator('[data-u="px"]')).to_have_class("on")
            expect(panel.locator(".sp-w")).to_have_value("1123")
            expect(panel.locator(".sp-h")).to_have_value("794")

            for group in ("ANSI", "ARCH", "JIS", "DIN 476"):
                panel.get_by_role("tab", name=group).click()
                expect(panel.locator(".norm:visible span").first).to_contain_text(" px")
            panel.get_by_role("tab", name="Ecrã").click()
            expect(conversion).to_be_hidden()
            expect(panel.locator(".norm:visible span").first).to_contain_text(" px")

            panel.locator('[data-u="mm"]').click()
            expect(panel.locator(".sp-w")).to_have_value("297")
            expect(panel.locator(".sp-h")).to_have_value("210")
            panel.get_by_role("tab", name="ISO 216").click()
            expect(a4.locator("span")).to_have_text("210 × 297 mm")

        check_panel(self.page.locator("#sizePanelBody"))
        self.page.locator("#btnCustom").click()
        self.page.keyboard.press("Control+Shift+P")
        check_panel(self.page.locator("#sheetPanel"))

    def choose_file(self, file, home=False):
        with self.page.expect_file_chooser() as picker:
            if home:
                self.page.locator("#btnOpenHome").click()
            else:
                self.page.locator("#btnFile").click()
                self.page.locator('#fileMenu [data-act="open"]').click()
        picker.value.set_files(file)

    def design_name_is(self, name):
        expect(self.page.locator("#docName")).to_have_value(name)

    def add_rect(self, name):
        self.page.evaluate("""id => __jr.canvas.add(new fabric.Rect({
            id, left: 18, top: 24, width: 30, height: 24, fill: '#005a9e'
        })).getObjects().length""", name)

    def object_ids(self):
        return self.page.evaluate("""__jr.canvas.getObjects()
            .filter(obj => !obj.isBg).map(obj => obj.id)""")

    def open_legacy(self, version=2):
        self.start()
        self.choose_file(FIXTURES / f"legacy-v{version}.jrstudio", home=True)
        self.design_name_is(f"JR Studio v{version}")
        self.page.wait_for_function("__jr.canvas.getObjects().some(obj => obj.id === 'legacy-0')")

    def test_legacy_versions_save_as_canja_and_reopen(self):
        self.start()
        with tempfile.TemporaryDirectory() as output:
            for version in (1, 2, 3):
                with self.subTest(version=version):
                    old = FIXTURES / f"legacy-v{version}.jrstudio"
                    original = old.read_bytes()
                    self.choose_file(old, home=version == 1)
                    self.design_name_is(f"JR Studio v{version}")
                    self.page.wait_for_function("__jr.canvas.getObjects().some(obj => obj.id === 'legacy-0')")
                    expect(self.dialog).to_be_hidden()
                    self.add_rect(f"edited-{version}")
                    with self.page.expect_download() as downloaded:
                        self.page.keyboard.press("Control+s")
                    self.assertTrue(downloaded.value.suggested_filename.endswith(".canja"))
                    saved = Path(output) / f"convertido-{version}.canja"
                    downloaded.value.save_as(saved)
                    result = json.loads(saved.read_text())
                    self.assertEqual(result["app"], "CANJA")
                    self.assertEqual(result["version"], 4)
                    self.assertEqual([360, 240], [result["width"], result["height"]])
                    ids = [
                        [obj["id"] for obj in sheet["canvas"]["objects"] if not obj.get("isBg")]
                        for sheet in result["pages"]
                    ]
                    self.assertEqual(ids, [["legacy-0", f"edited-{version}"], ["legacy-1"]])
                    self.assertEqual(old.read_bytes(), original)
                    expect(self.page.locator("#saveState")).to_have_text("Guardado")
                    self.page.evaluate("window.beforeReopen = __jr.doc")
                    self.choose_file(saved)
                    self.page.wait_for_function("""id => __jr.doc !== window.beforeReopen &&
                        __jr.canvas.getObjects().some(obj => obj.id === id)""", arg=f"edited-{version}")
                    expect(self.dialog).to_be_hidden()

    def test_replace_via_open_cancel_then_save(self):
        self.open_legacy()
        self.add_rect("to-save")
        self.choose_file(FIXTURES / "legacy-v3.jrstudio")
        expect(self.dialog).to_be_visible()
        expect(self.dialog.locator("p")).to_contain_text("JR Studio v2")
        if screenshot := os.environ.get("CANJA_TEST_SCREENSHOT"):
            self.page.screenshot(path=screenshot, animations="disabled")
        self.page.keyboard.press("Escape")
        expect(self.dialog).to_be_hidden()
        self.design_name_is("JR Studio v2")
        self.assertIn("to-save", self.object_ids())
        self.choose_file(FIXTURES / "legacy-v3.jrstudio")
        with self.page.expect_download() as download:
            self.dialog.get_by_role("button", name="Guardar e continuar").click()
        with open(download.value.path(), encoding="utf-8") as file:
            saved = json.load(file)
        self.assertIn("to-save", [obj["id"] for obj in saved["pages"][0]["canvas"]["objects"]])
        self.design_name_is("JR Studio v3")

    def test_drop_warns_and_preserves_autosave_in_history(self):
        self.open_legacy()
        self.page.locator("#docName").fill("Design com alterações")
        self.page.locator("#docName").press("Tab")
        self.page.wait_for_function("""() => JSON.parse(localStorage.getItem('jrstudio-autosave'))
            ?.unsavedChanges === true""")
        legacy = (FIXTURES / "legacy-v3.jrstudio").read_text()
        project_id = self.page.evaluate("__jr.doc.projectId")
        self.page.evaluate("""raw => {
            const transfer = new DataTransfer();
            transfer.items.add(new File([raw], 'arrastado.jrstudio', {type: 'application/json'}));
            document.querySelector('.workspace').dispatchEvent(new DragEvent('drop', {
                dataTransfer: transfer, bubbles: true, cancelable: true, clientX: 600, clientY: 430
            }));
        }""", legacy)
        expect(self.dialog).to_be_visible()
        self.dialog.get_by_role("button", name="Continuar sem guardar").click()
        self.design_name_is("JR Studio v3")
        previous = self.page.evaluate(
            "id => CanjaProjectHistory.createWebHistory().read(id)", project_id
        )
        self.assertEqual(json.loads(previous)["name"], "Design com alterações")

    def test_each_page_retains_undo_and_redo_through_reorder(self):
        self.open_legacy()
        self.add_rect("page-one")
        self.page.evaluate("__jr.gotoPage(1)")
        expect(self.page.locator("#btnUndo")).to_be_disabled()
        self.add_rect("page-two")
        self.page.evaluate("__jr.undo()")
        self.assertEqual(self.object_ids(), ["legacy-1"])
        self.page.evaluate("__jr.gotoPage(0)")
        expect(self.page.locator("#btnUndo")).to_be_enabled()
        expect(self.page.locator("#btnRedo")).to_be_disabled()
        self.page.evaluate("__jr.pageAction('down', 0)")
        self.page.evaluate("__jr.undo()")
        self.assertEqual(self.object_ids(), ["legacy-0"])
        self.page.evaluate("__jr.gotoPage(0)")
        self.page.evaluate("__jr.redo()")
        self.assertEqual(self.object_ids(), ["legacy-1", "page-two"])
        self.page.evaluate("__jr.pageAction('dup', 0)")
        self.page.wait_for_function("__jr.canvas.getObjects().some(obj => obj.id === 'page-two')")
        expect(self.page.locator("#btnUndo")).to_be_disabled()
        self.page.evaluate("__jr.gotoPage(0)")
        self.page.evaluate("__jr.undo()")
        self.assertEqual(self.object_ids(), ["legacy-1"])

    def test_home_recent_shows_five_in_a_row_and_reorders_on_open(self):
        self.start()
        self.page.evaluate("""async () => {
            for (let i = 1; i <= 7; i++) {
                await __jr.openFromText(JSON.stringify({
                    name: 'Design ' + i, width: 360, height: 240, pages: [null]
                }));
            }
        }""")
        self.page.locator("#btnHome").click()
        recent = self.page.locator("#homeRecent")
        cards = recent.locator("button.preset")
        expect(recent.locator("h2")).to_have_text("Aberto recentemente")
        expect(cards).to_have_text(["Design 7", "Design 6", "Design 5", "Design 4", "Design 3"])
        expect(recent.locator(".recent-remove:visible")).to_have_count(5)
        self.assertEqual(len({card.bounding_box()["y"] for card in cards.all()}), 1)
        if screenshot := os.environ.get("CANJA_RECENT_SCREENSHOT"):
            self.page.screenshot(path=screenshot, animations="disabled")
        cards.get_by_text("Design 4").click()
        self.design_name_is("Design 4")
        self.page.locator("#btnHome").click()
        expect(cards).to_have_text(["Design 4", "Design 7", "Design 6", "Design 5", "Design 3"])

        recent.get_by_role("button", name="Apagar Design 4").click()
        self.page.locator("#forgetDialog").get_by_role("button", name="Cancelar").click()
        expect(cards.first).to_have_text("Design 4")
        recent.get_by_role("button", name="Apagar Design 4").click()
        self.page.locator("#forgetDialog").get_by_role("button", name="Apagar").click()
        expect(cards).to_have_text(["Design 7", "Design 6", "Design 5", "Design 3", "Design 2"])

        cards.first.click()
        self.design_name_is("Design 7")
        self.page.locator("#btnHome").click()
        self.page.locator('#homeNav [data-view="projects"]').click()
        expect(recent.locator(".recent-remove:visible")).to_have_count(5)
        recent.get_by_role("button", name="Apagar Design 2").click()
        forget = self.page.locator("#forgetDialog")
        expect(forget.locator("#forgetMessage")).to_contain_text("«Design 2»")
        forget.get_by_role("button", name="Apagar").click()
        expect(cards).to_have_text(["Design 7", "Design 6", "Design 5", "Design 3", "Design 1"])
        expect(recent.locator(".recent-remove:visible")).to_have_count(5)
        self.assertEqual(self.page.evaluate("JSON.parse(localStorage.getItem('jrstudio-autosave')).name"), "Design 7")
        self.page.locator("#btnOpenHistory").click()
        expect(self.page.locator("#homeHistoryGroups button").first).to_be_visible()
        expect(self.page.locator("#homeHistoryGroups").get_by_text("Design 2", exact=True)).to_have_count(0)

    def test_desktop_save_cancel_keeps_design_and_legacy_requests_canja(self):
        self.page.add_init_script(NATIVE)
        self.start()
        legacy = (FIXTURES / "legacy-v1.jrstudio").read_text()
        await_open = """([data, path]) => {
            window.externalData = data;
            return window.externalOpen(path);
        }"""
        self.page.evaluate(await_open, [legacy, "C:/Projetos/antigo.jrstudio"])
        self.design_name_is("JR Studio v1")
        self.page.wait_for_function("__jr.canvas.getObjects().some(obj => obj.id === 'legacy-0')")
        self.add_rect("working-copy")
        target = (FIXTURES / "legacy-v2.jrstudio").read_text()
        self.page.evaluate("window.saveResult = null")
        self.page.evaluate("(args) => { void window.externalOpen(args); }", "C:/Projetos/antigo.jrstudio")
        self.dialog.get_by_role("button", name="Guardar e continuar").click()
        self.page.wait_for_function("() => window.saveOptions")
        expect(self.dialog).to_be_hidden()
        self.design_name_is("JR Studio v1")
        options = self.page.evaluate("window.saveOptions")
        self.assertIsNone(options["filePath"])
        self.assertTrue(options["defaultName"].endswith(".canja"))
        self.assertIn("working-copy", self.object_ids())
        self.page.evaluate("window.saveResult = 'C:/Projetos/novo.canja'")
        self.page.evaluate("""async ([data, path]) => {
            window.externalData = data;
            window.externalPromise = window.externalOpen(path);
        }""", [target, "C:/Projetos/outro.jrstudio"])
        self.dialog.get_by_role("button", name="Guardar e continuar").click()
        self.design_name_is("JR Studio v2")


if __name__ == "__main__":
    unittest.main(verbosity=2)
