The "main" branch is for code that is tested and working but not obfuscated (code from the "underconstruction" branch merges into "main").
The "underconstruction" branch is the branch where we work and push changes. Always comes from "main" and is merged back into "main" multiple times. This 
branch can have sub branches for features (but i dont think the project will be that complex).
The branch "built" always branches of main and is the code that will finally run on the backend and frontend. Parcel will have been used on this code 
to obfuscate it and maybe some other build tools as well. It will never merge back into main (open end). Each release it is branched from main.
