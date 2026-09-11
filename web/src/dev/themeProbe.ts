// DEV ONLY. `?theme=blue` replays a setTheme push with an accent nothing like
// the default, so the Config.Accent -> CSS-token path (and the derived hover /
// label-on-accent shades) can be eyeballed without editing config.lua and
// restarting a server.
//
// Blue is deliberately dark enough that the derived `--nx-acc-ink` should flip
// to white — if a filled button's label comes out black, that contrast pick is
// broken.
export const BLUE = {
  accent: '#2f6fed',
  dispatch: {
    enabled: true,
    toggleKey: 'F6',
    altToggleKey: '',
    prevKey: 'LEFT',
    nextKey: 'RIGHT',
    autoShowOnNewOrder: true,
    width: 340,
  },
};
