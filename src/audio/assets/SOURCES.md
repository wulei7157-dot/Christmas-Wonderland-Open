# Sound sources

- `quiet-snowfall.wav` is *Quiet Snowfall*, an original music-box and soft felt-key arrangement composed and rendered for Christmas Wonderland. The score, performance, and room reflections come from `scripts/render-soundscape.mjs`.
- `winter-breeze.wav` is original filtered, stereo wind designed and rendered by the same script. Both files are written as continuous loops.
- The bell uses the project’s existing original modal synthesis. Gift, arrival, and greeting cues use project-authored synthesis in `src/audio/soundCues.ts`.

These project-created assets are included for playback and distribution with Christmas Wonderland. The rendering uses no third-party samples, compositions, or recordings.

The WAV files are archival masters. The site loads only the lossless FLAC copies on demand. After rendering new masters, run these commands in this directory and verify decoded loop lengths before release.

```sh
ffmpeg -i quiet-snowfall.wav -compression_level 8 quiet-snowfall.flac
ffmpeg -i winter-breeze.wav -compression_level 8 winter-breeze.flac
```
