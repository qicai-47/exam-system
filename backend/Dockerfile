FROM maven:3.9-eclipse-temurin-21 AS build
WORKDIR /workspace

# Keep build-time memory bounded on small demo hosts.
ENV MAVEN_OPTS="-Xms128m -Xmx384m"

# Docker-build-only mirror for mainland China networks; does not affect local/CI Maven config.
COPY docker-maven-settings.xml /tmp/maven-settings.xml
COPY pom.xml .
RUN mvn -B -ntp -s /tmp/maven-settings.xml -DskipTests dependency:go-offline

COPY src ./src
RUN mvn -B -ntp -s /tmp/maven-settings.xml -Dmaven.test.skip=true package

FROM eclipse-temurin:21-jre
WORKDIR /app
COPY --from=build /workspace/target/exam-system-backend-0.1.0.jar /app/app.jar
EXPOSE 8080
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
