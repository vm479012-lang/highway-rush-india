# Highway Rush India 3.0
Feel the Road. Rule the Highway.

## Image assets (optional; gradients show if missing)
    assets/cover/cover-bg.png
    assets/modes/mode-highway-rush.png   mode-time-attack.png
                 mode-free-drive.png     mode-police-chase.png
    assets/environments/01-mumbai-pune.png     02-chennai-bengaluru.png
      03-coastal-highway.png   04-himalayan-pass.png   05-thar-desert.png
      06-urban-expressway.png  07-kerala-monsoon.png   08-tea-estate-ghat.png
      09-countryside-nh.png    10-sea-link.png
Names are case-sensitive on GitHub Pages and Vercel. Use images without brand logos or watermarks.

## Run
    npx serve .
Needs WebGL2 and access to cdn.jsdelivr.net for Three.js 0.170.0.

## Deploy
    git add -A
    git commit -m "Highway Rush India 3.0"
    git push
GitHub Pages: Settings → Pages → Deploy from a branch → main / root.
Vercel: import the repo, framework "Other", no build command.