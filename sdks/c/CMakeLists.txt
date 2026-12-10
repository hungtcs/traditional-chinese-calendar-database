if(ESP_PLATFORM)
  idf_component_register(
    SRCS "src/tccd.c"
    INCLUDE_DIRS "src"
  )
  return()
endif()

cmake_minimum_required(VERSION 3.16)
project(tccd VERSION 1.1.0 LANGUAGES C CXX)

add_library(tccd STATIC src/tccd.c)
add_library(tccd::tccd ALIAS tccd)

target_include_directories(tccd PUBLIC
  $<BUILD_INTERFACE:${CMAKE_CURRENT_SOURCE_DIR}/src>
  $<INSTALL_INTERFACE:include>
)
target_compile_features(tccd PUBLIC c_std_99)

option(TCCD_BUILD_TESTS "Build TCCD C/C++ unit tests" OFF)
if(TCCD_BUILD_TESTS)
  enable_testing()

  add_executable(test_tccd tests/test_tccd.c)
  target_link_libraries(test_tccd PRIVATE tccd)
  add_test(NAME test_tccd COMMAND test_tccd)

  add_executable(test_tccd_cpp tests/test_tccd_cpp.cpp)
  target_link_libraries(test_tccd_cpp PRIVATE tccd)
  target_compile_features(test_tccd_cpp PRIVATE cxx_std_17)
  add_test(NAME test_tccd_cpp COMMAND test_tccd_cpp)
endif()
