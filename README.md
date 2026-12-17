# Workspace panes（工作区分栏滚动）

Turns every expanded Workspace section in the sidebar into its own bounded,
scrollable pane:

- all of a Workspace's sessions are rendered inside the pane, so the repeated
  **Show more / 显示更多** clicks are gone;
- the Workspace header stays pinned while its sessions scroll;
- a 10px-tall divider strip with a visible grip line sits at the boundary
  between two expanded neighbouring panes (only while a next expanded pane
  exists; the last pane has no trailing divider). Drag it up or down to resize
  the two panes: one grows exactly as the other shrinks, so panes below the
  pair do not jump;
- double-click a divider (or press `Enter` on it) to reset both panes at that
  boundary to their default height; with the divider focused, `ArrowUp` /
  `ArrowDown` nudge it by 16px;
- wheel / trackpad scrolling inside a pane scrolls that pane first and falls
  through to the outer list when it reaches an edge. The native scrollbar thumb
  also drags normally;
- dragged heights are remembered per Workspace key in `localStorage`
  (`dsh-workspace-panes.heights.v1`). A freshly seen Workspace starts at the
  shipped five-row cap.

The browser keeps its own Workspace browser for everything else: grouping,
search, view options, drag reordering, row menus, hover cards and the
Workspace tree mode all still come from `dsh-client-ui-workspace`. When that
browser's documented DOM markers (`data-sidebar-list-area`, `role="tree"`,
`data-row-key`) are absent, the plugin does nothing instead of hiding controls
it cannot drive.

## Install

From GitHub:

```sh
dsh plugin --profile <profile> add github:Stontar/dsh-workspace-panes
```

Or install this directory as a local bundle (**Plugins → Add plugin**, or
`install_bundle` with the package directory). Developed and tested against DSH
0.3.0-rc.2.

Disabling or removing the bundle restores the shipped list, its short list and
the **Show more** buttons on the next render.

## Notes

- The Workspace tooltip/hover card is portaled to the document body by the
  host and is not clipped by the pane.
- Native session reordering still works inside a pane; drag markers at the very
  top/bottom edge of a scrolled pane may be clipped by the pane's scroll box.
- Sorting/searching hides the group sections (flat result list), where the
  plugin leaves the layout untouched.
- This is a DOM-level enhancement and therefore depends on the shipped
  attributes above; it is re-checked on every change and falls back instead of
  guessing.

MIT License. See `LICENSE`.
