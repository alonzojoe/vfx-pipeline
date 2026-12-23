# 04: vfx Studio opens and exports a long-form

**What to build:** A long-form shows up in vfx Studio's reel picker, its preview is 16:9 and fits the panel, and Export and Review run it like a reel. The preview and inspector read the frame size from the composition instead of assuming 1080×1920.

**Blocked by:** 01

**Status:** ready-for-agent

- [x] The composition's size is read from the page (tested)
- [x] A long-form previews at 16:9 and a reel still at 9:16
- [ ] Export renders a long-form; typecheck, tests and build pass

> Export runs `render.sh`, checked from the command line; the app's Export button wasn't clicked on a long-form.
