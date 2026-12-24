ARG PHP_VERSION=8.2

FROM php:${PHP_VERSION}-apache

# ARG before FROM is out of scope here; redeclare so the download URL is versioned.
ARG WORDPRESS_VERSION=latest

# Install system dependencies.
# php:7.4-apache and php:8.0-apache are Debian bullseye, whose security packages
# now live on archive.debian.org and 404 from deb.debian.org.
RUN set -eux; \
    if grep -Eq 'VERSION_CODENAME=(bullseye|buster)' /etc/os-release; then \
        if [ -f /etc/apt/sources.list ]; then \
            sed -i \
                -e 's|http://deb.debian.org/debian|http://archive.debian.org/debian|g' \
                -e 's|https://deb.debian.org/debian|http://archive.debian.org/debian|g' \
                -e 's|http://security.debian.org/debian-security|http://archive.debian.org/debian-security|g' \
                -e 's|http://deb.debian.org/debian-security|http://archive.debian.org/debian-security|g' \
                /etc/apt/sources.list; \
        fi; \
        find /etc/apt/sources.list.d -type f \( -name '*.list' -o -name '*.sources' \) -exec sed -i \
            -e 's|deb.debian.org|archive.debian.org|g' \
            -e 's|security.debian.org|archive.debian.org|g' \
            {} +; \
        printf 'Acquire::Check-Valid-Until "false";\n' > /etc/apt/apt.conf.d/99archive; \
    fi; \
    apt-get update; \
    apt-get install -y --no-install-recommends \
        curl \
        git \
        unzip \
        libzip-dev \
        libpng-dev \
        libjpeg-dev \
        libfreetype6-dev \
        libxml2-dev \
        ca-certificates; \
    docker-php-ext-install -j"$(nproc)" \
        zip \
        gd \
        mysqli; \
    a2enmod rewrite; \
    rm -rf /var/lib/apt/lists/*

# Install Composer
COPY --from=composer:latest /usr/bin/composer /usr/bin/composer

# Set working directory
WORKDIR /var/www/html

# Download WordPress
RUN set -eux; \
    if [ "${WORDPRESS_VERSION}" = "latest" ]; then \
        WP_URL="https://wordpress.org/latest.tar.gz"; \
    else \
        WP_URL="https://wordpress.org/wordpress-${WORDPRESS_VERSION}.tar.gz"; \
    fi; \
    curl -fsSL --retry 5 --retry-delay 2 --retry-all-errors -o /tmp/wordpress.tar.gz "${WP_URL}"; \
    gzip -t /tmp/wordpress.tar.gz; \
    tar -xzf /tmp/wordpress.tar.gz --strip-components=1 -C /var/www/html; \
    rm /tmp/wordpress.tar.gz

# Copy plugin into WordPress plugins directory
COPY . /var/www/html/wp-content/plugins/wp-easter-egg/

# Install Composer dependencies for the plugin
RUN cd /var/www/html/wp-content/plugins/wp-easter-egg \
    && composer install --no-interaction --prefer-dist --no-dev

# Set proper permissions
RUN chown -R www-data:www-data /var/www/html \
    && chmod -R 755 /var/www/html/wp-content

# Enable Apache rewrite
RUN sed -i 's/AllowOverride None/AllowOverride All/' /etc/apache2/apache2.conf

# Expose port 80
EXPOSE 80

# Start Apache
CMD ["apache2-foreground"]
