/** Tailwind classes for this view. Colours, type and radii come from the shared theme. */
const styles = {
  office: [
    "office-office relative isolate min-w-0 min-h-0 overflow-hidden rounded-[inherit] @container size-full",
    // HUD colors inherit the current appearance. The evening setting keeps
    // a dark canvas even when the rest of the application is in light mode.
    "[--office-bg:var(--background)] [--office-surface:var(--card)] [--office-line:var(--border)] [--office-control-line:var(--input)] [--office-text:var(--foreground)] [--office-muted:var(--muted-foreground)] [--office-hover:var(--accent)] [--office-map-line:var(--input)] [--office-accent:var(--link)] [--office-presence:var(--success)] [--office-simulation:var(--info)] [--office-copper:var(--warning)]",
    "[--office-grid:color-mix(in_srgb,var(--link)_16%,transparent)] [--office-glow:color-mix(in_srgb,var(--clay)_12%,transparent)] [--office-depth:color-mix(in_srgb,var(--lagoon)_16%,transparent)]",
    "bg-(color:--office-bg) bg-[image:radial-gradient(circle_at_1px_1px,var(--office-grid)_0.85px,transparent_1px),radial-gradient(ellipse_at_50%_112%,var(--office-depth),transparent_68%),radial-gradient(ellipse_at_24%_-12%,var(--office-glow),transparent_62%)] [background-size:18px_18px,100%_100%,100%_100%] text-(color:--office-text)",
    "data-[night=true]:[--office-bg:color-mix(in_srgb,var(--depth)_24%,#06131d)] data-[night=true]:[--office-surface:color-mix(in_srgb,var(--depth)_40%,#10232b)] data-[night=true]:[--office-line:#48616a] data-[night=true]:[--office-control-line:#91a4ae] data-[night=true]:[--office-text:#effaf8] data-[night=true]:[--office-muted:#cedde6] data-[night=true]:[--office-hover:#30464e] data-[night=true]:[--office-map-line:#8ea9b1] data-[night=true]:[--office-accent:var(--mist)] data-[night=true]:[--office-presence:#6ee7b7] data-[night=true]:[--office-simulation:#95d5ff] data-[night=true]:[--office-copper:#ffd393] data-[night=true]:[--office-grid:color-mix(in_srgb,var(--mist)_16%,transparent)] data-[night=true]:[--office-glow:color-mix(in_srgb,var(--mist)_8%,transparent)] data-[night=true]:[--office-depth:color-mix(in_srgb,var(--depth)_35%,transparent)] data-[night=true]:[color-scheme:dark]",
    "[&:fullscreen]:w-[100dvw] [&:fullscreen]:h-dvh [&:fullscreen]:max-w-none [&:fullscreen]:max-h-none [&:fullscreen]:border-0 [&:fullscreen]:rounded-none",
  ].join(" "),
  canvasHost:
    "office-canvas-host absolute inset-0 min-w-0 min-h-0 overflow-hidden touch-none [&_canvas]:block [&_canvas]:max-w-none [&_canvas]:max-h-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-(color:--office-accent) focus-visible:-outline-offset-4",
  deskMarkers: "absolute inset-0 z-1 overflow-clip pointer-events-none",
  deskMarker:
    "absolute left-[calc(var(--office-camera-x)_+_var(--desk-x)_*_var(--office-camera-scale))] top-[calc(var(--office-camera-y)_+_var(--desk-y)_*_var(--office-camera-scale))] [transform:translate(-50%,calc(-100%_-_5px))] inline-flex items-center justify-center gap-1 min-w-6.5 min-h-6.25 max-w-32.5 py-0.75 px-1.5 border border-(color:--office-line) rounded-md bg-(color:--office-surface) shadow-panel text-(color:--office-text) [font:inherit] text-xs font-semibold leading-none cursor-pointer pointer-events-auto touch-manipulation after:content-[''] after:absolute after:top-full after:left-[50%] after:w-0.5 after:h-1.25 after:bg-(color:--office-text) hover:z-1 hover:border-(color:--office-accent) focus-visible:z-1 focus-visible:border-(color:--office-accent) focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-(color:--office-accent) focus-visible:outline-offset-2 data-[selected=true]:z-1 data-[selected=true]:border-(color:--office-accent) [&_svg]:flex-none @max-[550px]:min-h-7 @max-[550px]:min-w-7 @max-[550px]:gap-0.5 @max-[550px]:py-0.75 @max-[550px]:px-1",
  waitingIcon: "text-(color:--office-copper)",
  approvalIcon: "text-(color:--office-accent)",
  markerName:
    'truncate [.office-office[data-compact="true"]_&]:hidden @max-[550px]:hidden @max-[550px]:[.office-office[data-show-marker-names="true"]_&]:inline',
  markerSim: "text-xs font-medium text-(color:--office-simulation)",
  header:
    'absolute z-2 top-4.5 right-4.5 left-5 grid grid-cols-[minmax(0,1fr)_auto] items-start gap-y-3 gap-x-5 min-w-0 pointer-events-none [.office-office[data-compact="true"]_&]:flex [.office-office[data-compact="true"]_&]:items-start [.office-office[data-compact="true"]_&]:justify-between [.office-office[data-compact="true"]_&]:gap-1.5 @max-[640px]:gap-2 @max-[640px]:[inset:12px_12px_auto]',
  heading:
    'flex items-center self-start gap-2.5 min-w-0 [.office-office[data-compact="true"]_&]:hidden [.office-office[data-focused="true"]_&]:justify-self-start [.office-office[data-focused="true"]_&]:gap-1.75 [.office-office[data-focused="true"]_&]:max-w-full [.office-office[data-focused="true"]_&]:py-1.5 [.office-office[data-focused="true"]_&]:px-2.25 [.office-office[data-focused="true"]_&]:border [.office-office[data-focused="true"]_&]:border-(color:--office-line) [.office-office[data-focused="true"]_&]:rounded-lg [.office-office[data-focused="true"]_&]:bg-(color:--office-surface)',
  title:
    'text-(color:--office-text) text-lg leading-[1.15] font-semibold tracking-[-0.4px] [.office-office[data-compact="true"]_&]:text-xl @max-[640px]:text-base @max-[640px]:[.office-office[data-compact="true"]_&]:text-base',
  lightLabel: "text-(color:--office-muted) text-xs leading-[1.4] mt-0.75",
  activitySummary:
    "col-[1/-1] flex items-center flex-wrap gap-y-1.75 gap-x-3 min-w-0 text-(color:--office-muted) text-xs leading-[1.5]",
  liveLabel:
    "inline-flex items-center gap-1.5 py-1 px-1.75 bg-(color:--office-surface) border border-(color:--office-line) rounded-md",
  simulationLabel:
    "inline-flex items-center py-1 px-2 border border-(color:--office-line) rounded-md bg-(color:--office-surface) text-(color:--office-simulation) font-semibold",
  tools:
    'flex items-center gap-1.5 min-w-0 pointer-events-auto [.office-office[data-compact="true"]_&]:order-1 [.office-office[data-compact="true"]_&]:ml-auto @max-[640px]:gap-1',
  focusField:
    "relative w-43 min-w-0 [&_select]:block [&_select]:w-full [&_select]:min-w-0 [&_select]:max-w-full [&_select]:h-9 [&_select]:text-sm [&_select]:p-0 [&_select]:pr-7.5 [&_select]:pl-2.5 [&_select]:border [&_select]:border-(color:--office-control-line) [&_select]:rounded-md [&_select]:appearance-none [&_select]:bg-(color:--office-surface) [&_select]:text-(color:--office-muted) [&_select]:leading-[1.4] [&_select]:text-ellipsis [&>svg]:absolute [&>svg]:top-[50%] [&>svg]:right-2.5 [&>svg]:block [&>svg]:[transform:translateY(-50%)] [&>svg]:text-(color:--office-muted) [&>svg]:pointer-events-none [&>svg]:size-3.5 [&_select:focus-visible]:outline-2 [&_select:focus-visible]:outline-solid [&_select:focus-visible]:outline-(color:--office-accent) [&_select:focus-visible]:outline-offset-2 @max-[768px]:[&_select]:h-11 touch:[&_select]:text-base @max-[640px]:w-[clamp(85px,28cqw,160px)] @max-[440px]:[.office-office:not(:fullscreen)_&]:hidden",
  tool: "grid place-items-center flex-[0_0_36px] min-w-9 p-0 border border-(color:--office-line) rounded-lg bg-(color:--office-surface) text-(color:--office-text) cursor-pointer transition-colors duration-150 size-9 [&_svg]:block [&_svg]:shrink-0 [&_svg]:size-4 [&:hover:not(:disabled)]:bg-(color:--office-hover) focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-(color:--office-accent) focus-visible:outline-offset-2 disabled:opacity-45 disabled:cursor-default [.office-zoom-controls_&]:border-transparent [.office-zoom-controls_&]:bg-transparent @max-[768px]:basis-11 @max-[768px]:min-w-11 @max-[768px]:size-11 motion-reduce:transition-none",
  notice:
    'col-span-full py-2 px-2.75 border border-(color:--office-line) rounded-md bg-(color:--office-surface) text-(color:--office-muted) text-xs wrap-anywhere [.office-office[data-compact="true"]_&]:absolute [.office-office[data-compact="true"]_&]:top-full',
  message:
    "absolute inset-0 flex flex-col items-center justify-center gap-2 p-6 text-(color:--office-muted) text-sm text-center wrap-anywhere pointer-events-none [&_p]:max-w-100",
  messageDetail: "text-xs leading-[1.6]",
  footer:
    "absolute z-2 right-4.5 bottom-4 left-4.5 flex flex-wrap items-center justify-between gap-y-2 gap-x-3 min-w-0 pointer-events-none @max-[640px]:right-2.5 @max-[640px]:bottom-2.5 @max-[640px]:left-2.5 @max-[640px]:gap-1.5",
  legend:
    'flex flex-wrap items-center gap-y-2 gap-x-3 min-w-0 py-2.5 px-3 border border-(color:--office-line) rounded-lg bg-(color:--office-surface) text-(color:--office-muted) text-xs leading-[1.5] [.office-office[data-compact="true"]_&]:hidden @max-[640px]:border-0 @max-[640px]:py-1.25 @max-[640px]:px-1.75 @max-[640px]:bg-(color:--office-surface)',
  personLink:
    "flex flex-wrap items-center min-w-0 py-2.5 px-3 border border-(color:--office-line) rounded-lg bg-(color:--office-surface) text-(color:--office-muted) text-xs leading-[1.5] pointer-events-auto min-h-10 gap-2 max-w-full font-semibold [&>svg]:flex-none [&>span]:truncate hover:text-(color:--office-text) hover:bg-(color:--office-hover) focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-(color:--office-accent) @max-[640px]:text-xs @max-[640px]:min-h-11 @max-[440px]:max-w-full",
  employeeCount: "flex items-center gap-1.5 whitespace-nowrap",
  secondary:
    'flex items-center gap-1.5 whitespace-nowrap border-l border-l-(color:--office-line) pl-3 [.office-office[data-compact="true"]_&]:hidden @max-[640px]:hidden',
  zoomControls:
    "office-zoom-controls grid grid-cols-[36px_38px_36px_36px] items-center gap-0.5 shrink-0 ml-auto p-0.75 border border-(color:--office-line) rounded-xl shadow-panel bg-(color:--office-surface) pointer-events-auto @max-[768px]:grid-cols-[44px_40px_44px_44px]",
  zoomValue:
    "text-(color:--office-muted) text-xs font-semibold tabular-nums text-center",
  minimap:
    "absolute z-2 right-4.5 bottom-[calc(var(--office-footer-height,44px)_+_27px)] block w-26 h-18.75 border border-(color:--office-line) rounded-xl shadow-panel bg-(color:--office-surface) @max-[640px]:hidden",
  cameraHelp:
    "absolute overflow-hidden [clip-path:inset(50%)] size-px [.office-canvas-host:focus-visible+&]:z-3 [.office-canvas-host:focus-visible+&]:[inset:auto_12px_calc(var(--office-footer-height,44px)_+_26px)] [.office-canvas-host:focus-visible+&]:w-fit [.office-canvas-host:focus-visible+&]:max-w-[min(380px,calc(100%_-_24px))] [.office-canvas-host:focus-visible+&]:h-auto [.office-canvas-host:focus-visible+&]:py-2 [.office-canvas-host:focus-visible+&]:px-3 [.office-canvas-host:focus-visible+&]:border [.office-canvas-host:focus-visible+&]:border-(color:--office-line) [.office-canvas-host:focus-visible+&]:rounded-md [.office-canvas-host:focus-visible+&]:text-(color:--office-text) [.office-canvas-host:focus-visible+&]:bg-(color:--office-surface) [.office-canvas-host:focus-visible+&]:text-xs [.office-canvas-host:focus-visible+&]:[clip-path:none]",
};
export default styles;
