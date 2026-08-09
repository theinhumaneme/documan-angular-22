# syntax=docker/dockerfile:1

### STAGE 1: Build Files ###
FROM node:26-alpine AS build
WORKDIR /usr/src/app

# Lockfile and manifest first, so the dependency layer is only invalidated when
# they change rather than on every source edit.
COPY package-lock.json .
COPY package.json .
# `ci` rather than `install`: it installs exactly the lockfile and fails if the
# two have drifted, which is the property you want in a build nobody watches.
# The Angular CLI is not installed globally — it is already a devDependency, and
# a second global copy is a second version to disagree with the local one.
RUN npm ci

COPY . .

# The Clerk publishable key is baked in here rather than supplied at runtime.
#
# A single-page application has no server to read configuration on its behalf:
# whatever it knows is already in the JavaScript the browser downloads. So one
# image serves one Clerk instance, and pointing a deployment at a different one
# means rebuilding.
#
# That is acceptable *because the publishable key is not a secret* — it is sent
# to every visitor by design and identifies the instance, not the holder. Clerk's
# secret key must never be built into anything, and neither service uses it.
ARG CLERK_PUBLISHABLE_KEY=<>YOUR_PUBLISHABLE_KEY_HERE<>
ARG CLERK_JWT_TEMPLATE=documan
RUN sed -i \
      -e "s|publishableKey: '.*'|publishableKey: '${CLERK_PUBLISHABLE_KEY}'|" \
      -e "s|jwtTemplate: '.*'|jwtTemplate: '${CLERK_JWT_TEMPLATE}'|" \
      src/environments/clerk.ts \
 && grep -q "${CLERK_PUBLISHABLE_KEY}" src/environments/clerk.ts

ARG ENV
RUN if [ -z "$ENV" ] ; then echo "development mode on" ; else echo $ENV; fi
RUN if [ "$ENV" = "production" ] ; then npx ng build -c production ; \
    elif [ "$ENV" = "staging" ] ; then npx ng build -c production ; \
    elif [ -z "$ENV" ] || [ "$ENV" = "dev" ] ; then npx ng build -c development ; \
    else echo "invalid profile, build stopped" && exit 1 ; fi

# Pre-compress everything worth compressing, so nginx serves a ready-made .gz
# instead of deflating the same file on every request. `-k` keeps the original
# for clients that do not accept gzip; nginx picks between them via gzip_static.
RUN find dist/documan/browser \
      -type f \( -name '*.js' -o -name '*.css' -o -name '*.html' \
                 -o -name '*.svg' -o -name '*.json' -o -name '*.txt' \) \
      -size +1k -exec gzip -9 -k {} \;

### STAGE 2: Package Files ###
FROM nginx:1.27-alpine
COPY nginx/default.conf /etc/nginx/conf.d/
RUN rm -rf /usr/share/nginx/html/*
COPY --from=build /usr/src/app/dist/documan/browser /usr/share/nginx/html

EXPOSE 80

# 127.0.0.1, not localhost: Alpine resolves localhost to ::1 first and `listen 80`
# binds IPv4 only, so the probe was refused on every run and the container read as
# unhealthy while serving traffic perfectly.
HEALTHCHECK --interval=10s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
