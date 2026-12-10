FROM eclipse-temurin:25-jdk AS build
WORKDIR /app
COPY backend/src/ backend/src/
RUN mkdir -p out && find backend/src -name '*.java' > sources.txt && javac -encoding UTF-8 -d out @sources.txt

FROM eclipse-temurin:25-jre
WORKDIR /app
COPY --from=build /app/out/ out/
COPY frontend/ frontend/
COPY data/ seed-data/
COPY scripts/start-cloud.sh /app/start-cloud.sh
RUN sed -i 's/\r$//' /app/start-cloud.sh && chmod +x /app/start-cloud.sh
ENV HOST=0.0.0.0
ENV TZ=Asia/Kuala_Lumpur
CMD ["/app/start-cloud.sh"]
