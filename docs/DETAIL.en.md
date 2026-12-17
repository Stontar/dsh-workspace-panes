# Workspace panes

Each Workspace section of the sidebar's grouped session list becomes its own
scrollable window instead of hiding all but five sessions behind repeated
**Show more** clicks:

- every session of a Workspace stays inside its own window, with the Workspace
  header pinned to the top;
- a 10px-tall divider strip with a visible grip line sits between two expanded
  neighbouring panes (for example between the default Workspace and Ungrouped).
  A handle is shown only while the pane below it is also expanded; the last
  pane has no trailing handle. Dragging keeps the pair's total height constant:
  one pane grows as the other shrinks, and panes below do not jump;
- double-click a divider or press `Enter` to reset both panes at that boundary
  to their default cap (up to five rows; a pane with fewer rows keeps its
  natural height). With the divider focused, `ArrowUp` / `ArrowDown` move it by
  16px. Its accessible value reports about how many sessions are visible;
- wheel / trackpad scrolling inside a pane scrolls that pane first and chains
  to the outer list once it reaches an edge; the pane's own scrollbar can also
  be dragged;
- dragged heights are stored per Workspace key in `localStorage`
  (`dsh-workspace-panes.heights.v1`) and survive reloads. A folded Workspace
  shows neither a height nor a divider; if folding one side of a boundary
  leaves the other side without a resizable neighbour, the surviving pane
  temporarily returns to the default cap, and its saved height is restored
  once both sides are expanded again.

The plugin does not replace the official `ui-workspace`: grouping, search,
view options, drag reordering, row menus, hover cards and Workspace tree mode
all stay as shipped. It relies on the documented stable markers
(`data-sidebar-list-area`, `role="tree"`, `data-row-key`) and does nothing
when those are absent.

Tested against DSH 0.3.0-rc.2 on Windows.
