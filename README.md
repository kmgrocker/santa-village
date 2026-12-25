# Ho Ho Hollow: Santa's Midnight Rush

A free 3D Christmas game that runs in your browser. Nothing to install and no account.

![Santa in the snowy town square, facing the Great Fir](docs/screenshot.jpg)

A squall clipped Santa's sleigh on the Clock Tower. Gifts are scattered across Hollyhock Hollow, the reindeer have bolted, and the Star on the Great Fir has gone dark. Until it shines, midnight can't come.

## How to play

1. **Find gifts.** Walk to the golden glows. Your sack holds three.
2. **Read the tag.** It says who the gift is for and where they are.
3. **Give it to them.** Each gift lights more of the Great Fir.
4. **Call the reindeer home.** Some want something first.
5. **Stop the Snow Imps.** Two snowballs and an imp drops the gift it stole.

When every gift and reindeer is home, midnight strikes and the finale begins. There is no time limit.

| Mode            | Gifts | Reindeer |
| --------------- | ----- | -------- |
| Begin the night | 24    | 8        |
| Short night     | 10    | 4        |

Progress is saved in your browser. Choose **Continue** on the title screen to pick up where you left off.

### Controls

| Action                                        | Keyboard and mouse | Touch                     | Gamepad (Xbox layout)  |
| --------------------------------------------- | ------------------ | ------------------------- | ---------------------- |
| Walk                                          | WASD or arrow keys | Joystick                  | Left stick             |
| Run                                           | Hold Shift         | Push joystick to the edge | Push stick to the edge |
| Look around                                   | Drag               | Drag                      | Right stick            |
| Zoom                                          | Scroll             |                           |                        |
| Pick up, give, talk, call a reindeer          | E or Enter         | Tap the gold prompt       | A                      |
| Walk to the nearest owner of a gift you carry | G                  | Guide                     |                        |
| Ho-Ho-Ho: reveal nearby gifts and owners      | Q                  | Ho-Ho                     | Y                      |
| Throw a snowball                              | F or click         | Throw                     | X or right trigger     |
| Jump                                          | Space              | Jump                      | B                      |
| Hide the HUD, mute, help                      | H, M, ?            | Sound and help buttons    |                        |

**Stuck?** Press Q to reveal what is near, or G to be walked to someone whose gift you carry.

**Running slowly?** Close other tabs and check that hardware acceleration is on in your browser. A laptop or desktop is recommended.

## Run it on your computer

You need [Node.js](https://nodejs.org) 24.

```sh
npm install
npm run dev
```

Open the address it prints. No API keys are needed: the voices and models are already in the repository.

| Command           | What it does                                                                 |
| ----------------- | ---------------------------------------------------------------------------- |
| `npm run build`   | Builds the site into `dist/`                                                 |
| `npm run preview` | Serves the built site                                                        |
| `npm test`        | Plays the game in Chrome and checks it (needs Google Chrome)                 |
| `npm run voice`   | Re-records changed voice lines (needs an ElevenLabs key, see `.env.example`) |

## Deploy to Vercel

1. Push this repository to GitHub.
2. In Vercel, choose **Add New > Project** and import it.
3. Click **Deploy**.

`vercel.json` holds all the settings, and no environment variables are needed. Later pushes to `main` deploy on their own.

## Made with

[Three.js](https://threejs.org), [Vite](https://vite.dev), Blender models and ElevenLabs voices. The carols are traditional and in the public domain.
